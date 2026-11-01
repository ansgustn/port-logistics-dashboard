import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { fileURLToPath } from 'url';

// ---------------------------------------------------------------
// 부산신항 실제 도로망 (OpenStreetMap Overpass API)
//  - 서버 기동 시 Overpass API에서 실제 도로(way)와 교차로(node)를 받아 그래프로 구성
//  - API가 응답하지 않으면 backend/data/osm_roads.json 캐시를 사용
//  - A* 알고리즘으로 최단 시간 경로 탐색 (혼잡도·통제 구간 반영)
// ---------------------------------------------------------------

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = path.resolve(__dirname, '../../data/osm_roads.json');

// 신항 북컨테이너부두 ~ 녹산산단 ~ 웅동 배후단지 범위 (남, 서, 북, 동)
const BBOX = [35.060, 128.770, 35.115, 128.860];
const HIGHWAY_FILTER = '^(motorway|trunk|primary|secondary|tertiary|unclassified|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$';
const OVERPASS_URLS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter'
];

// 도로 등급별 화물차 주행 속도 (km/h)
const SPEED_KMH = {
    motorway: 80, trunk: 70, primary: 60, secondary: 50, tertiary: 40, unclassified: 30,
    motorway_link: 40, trunk_link: 40, primary_link: 35, secondary_link: 30, tertiary_link: 30
};
const MAX_SPEED_MS = 80 / 3.6;

// 터미널 게이트 = OSM 상의 실제 톨게이트(barrier=toll_booth) 위치
// 출발/귀로 거점 = 화물차가 항만으로 진입하는 배후단지·간선도로 지점
export const GATES = [
    { code: 'PNIT', name: 'PNIT 게이트', lng: 128.8317, lat: 35.0828 },
    { code: 'PNC', name: 'PNC 게이트', lng: 128.8150, lat: 35.0815 },
    { code: 'HJNC', name: 'HJNC 게이트', lng: 128.7977, lat: 35.0821 },
    { code: 'HPNT', name: 'HPNT 게이트', lng: 128.7848, lat: 35.0819 },
    { code: 'BCT', name: '남컨 게이트', lng: 128.8333, lat: 35.0700 }
];
export const DEPOTS = [
    { code: 'NOKSAN', name: '녹산국가산단', lng: 128.8385, lat: 35.0983 },
    { code: 'UNGDONG', name: '웅동 배후단지', lng: 128.7950, lat: 35.1050 },
    { code: 'GAKDEOK', name: '가덕·거가대로', lng: 128.8480, lat: 35.0760 },
    { code: 'YONGWON', name: '용원·진해대로', lng: 128.7800, lat: 35.1000 }
];

const toRad = (d) => d * Math.PI / 180;
export const haversine = (a, b) => {
    const dLat = toRad(b[1] - a[1]);
    const dLng = toRad(b[0] - a[0]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
};
export const bearing = (a, b) => {
    const y = Math.sin(toRad(b[0] - a[0])) * Math.cos(toRad(b[1]));
    const x = Math.cos(toRad(a[1])) * Math.sin(toRad(b[1])) - Math.sin(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.cos(toRad(b[0] - a[0]));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
};

// ---------------- 그래프 상태 ----------------
const nodes = new Map();   // osmNodeId -> { id, coord:[lng,lat], out:[edgeIdx] }
let edges = [];            // { id, from, to, coords, cum, length, speed, name, highway, segId }
let segments = [];         // 화면 표시/통제 단위(양방향 묶음) { id, coords, name, highway, edgeIds, blocked, blockReason }
let loaded = false;
let source = 'none';

const fetchOverpass = async (quiet = false) => {
    const query = `[out:json][timeout:60];(way["highway"~"${HIGHWAY_FILTER}"](${BBOX.join(',')}););out geom;`;
    for (const url of OVERPASS_URLS) {
        try {
            const res = await axios.post(url, new URLSearchParams({ data: query }).toString(), {
                timeout: 45000,
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'User-Agent': 'PortLogisticsDashboard/1.0 (smart-port research project)',
                    Accept: 'application/json'
                }
            });
            if (res.data?.elements?.length) return res.data;
        } catch (e) {
            if (!quiet) console.warn(`⚠️ Overpass API 실패 (${url}): ${e.message}`);
        }
    }
    return null;
};

const buildGraph = (osm) => {
    nodes.clear();
    edges = [];
    segments = [];
    const ways = osm.elements.filter(e => e.type === 'way' && e.geometry && e.nodes?.length >= 2);

    // 2개 이상의 way가 공유하거나 way의 끝점인 노드 = 교차로(그래프 노드)
    const useCount = new Map();
    for (const w of ways) {
        w.nodes.forEach((id, i) => {
            const isEnd = i === 0 || i === w.nodes.length - 1;
            useCount.set(id, (useCount.get(id) || 0) + (isEnd ? 2 : 1));
        });
    }

    const ensureNode = (id, g) => {
        if (!nodes.has(id)) nodes.set(id, { id, coord: [g.lon, g.lat], out: [] });
        return nodes.get(id);
    };

    const addEdge = (from, to, coords, w, segId) => {
        const cum = [0];
        for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + haversine(coords[i - 1], coords[i]));
        const edge = {
            id: edges.length, from, to, coords, cum, length: cum[cum.length - 1],
            speed: (SPEED_KMH[w.tags.highway] || 30) / 3.6,
            name: w.tags.name || w.tags.ref || '이름 없는 도로',
            highway: w.tags.highway, segId
        };
        edges.push(edge);
        nodes.get(from).out.push(edge.id);
        segments[segId].edgeIds.push(edge.id);
    };

    for (const w of ways) {
        const oneway = w.tags.oneway === 'yes' || w.tags.oneway === '1' || w.tags.highway === 'motorway'
            || (w.tags.highway.endsWith('_link') && w.tags.oneway !== 'no') || w.tags.junction === 'roundabout';
        const reverseOnly = w.tags.oneway === '-1';
        let startIdx = 0;
        for (let i = 1; i < w.nodes.length; i++) {
            const isSplit = i === w.nodes.length - 1 || useCount.get(w.nodes[i]) > 1;
            if (!isSplit) continue;
            const coords = w.geometry.slice(startIdx, i + 1).map(g => [g.lon, g.lat]);
            const a = w.nodes[startIdx], b = w.nodes[i];
            ensureNode(a, w.geometry[startIdx]);
            ensureNode(b, w.geometry[i]);
            const segId = segments.length;
            segments.push({ id: segId, coords, name: w.tags.name || w.tags.ref || '', highway: w.tags.highway, edgeIds: [], blocked: false, blockReason: null });
            if (!reverseOnly) addEdge(a, b, coords, w, segId);
            if (!oneway || reverseOnly) addEdge(b, a, [...coords].reverse(), w, segId);
            startIdx = i;
        }
    }

    // 가장 큰 연결 요소만 남겨 고립된 도로 조각으로 경로가 끊기는 일을 방지
    const undirected = new Map();
    for (const e of edges) {
        if (!undirected.has(e.from)) undirected.set(e.from, []);
        if (!undirected.has(e.to)) undirected.set(e.to, []);
        undirected.get(e.from).push(e.to);
        undirected.get(e.to).push(e.from);
    }
    const seen = new Set();
    let best = [];
    for (const id of undirected.keys()) {
        if (seen.has(id)) continue;
        const comp = [id];
        seen.add(id);
        for (let k = 0; k < comp.length; k++) {
            for (const n of undirected.get(comp[k])) if (!seen.has(n)) { seen.add(n); comp.push(n); }
        }
        if (comp.length > best.length) best = comp;
    }
    const keep = new Set(best);
    for (const id of [...nodes.keys()]) if (!keep.has(id)) nodes.delete(id);
    for (const n of nodes.values()) n.out = n.out.filter(eid => keep.has(edges[eid].to));
    for (const s of segments) s.edgeIds = s.edgeIds.filter(eid => keep.has(edges[eid].from));
};

const CACHE_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

const saveCache = (osm) => {
    try {
        fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
        fs.writeFileSync(CACHE_FILE, JSON.stringify(osm));
    } catch (e) {
        console.warn('⚠️ 도로망 캐시 저장 실패:', e.message);
    }
};

export const loadRoadNetwork = async () => {
    // Overpass 공용 서버는 응답이 수십 초씩 걸릴 때가 많아, 7일 이내 캐시가 있으면 바로 사용하고
    // 백그라운드에서 최신 데이터로 캐시만 갱신(다음 기동 시 반영)합니다.
    const hasCache = fs.existsSync(CACHE_FILE);
    const cacheFresh = hasCache && Date.now() - fs.statSync(CACHE_FILE).mtimeMs < CACHE_MAX_AGE_MS;
    let osm = null;
    if (cacheFresh) {
        osm = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
        source = 'OpenStreetMap Overpass API (7일 캐시)';
    } else {
        osm = await fetchOverpass();
        if (osm) {
            source = 'OpenStreetMap Overpass API (실시간 수신)';
            saveCache(osm);
        } else if (hasCache) {
            osm = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
            source = 'OpenStreetMap 캐시 (API 응답 없음)';
        } else {
            console.error('❌ 도로망 데이터를 불러오지 못했습니다 (Overpass API·캐시 모두 없음)');
            return false;
        }
    }
    if (cacheFresh) fetchOverpass(true).then(fresh => fresh && saveCache(fresh));
    buildGraph(osm);
    loaded = true;
    console.log(`🗺️  실제 도로망 로드: ${source} — 교차로 ${nodes.size}개, 도로 구간 ${segments.filter(s => s.edgeIds.length).length}개`);
    return true;
};

export const isLoaded = () => loaded;
export const getSource = () => source;
export const getEdge = (id) => edges[id];
export const getNode = (id) => nodes.get(id);
export const getSegment = (id) => segments[id];
export const isEdgeBlocked = (edgeId) => segments[edges[edgeId].segId].blocked;

export const nearestNode = (lng, lat) => {
    let best = null, bestD = Infinity;
    for (const n of nodes.values()) {
        if (!n.out.length) continue;
        const d = haversine([lng, lat], n.coord);
        if (d < bestD) { bestD = d; best = n.id; }
    }
    return best;
};

// 화면 표시용 도로 구간 목록
export const getSegmentsForClient = () => segments
    .filter(s => s.edgeIds.length)
    .map(s => ({ id: s.id, path: s.coords, name: s.name, highway: s.highway }));

export const getBlockedSegments = () => segments.filter(s => s.blocked).map(s => ({
    id: s.id, name: s.name || '이름 없는 도로', reason: s.blockReason, until: s.blockedUntil,
    position: s.coords[Math.floor(s.coords.length / 2)]
}));

export const setSegmentBlocked = (segId, blocked, reason = null, durationMs = null) => {
    const s = segments[segId];
    if (!s) return null;
    s.blocked = blocked;
    s.blockReason = blocked ? reason : null;
    s.blockedUntil = blocked && durationMs ? Date.now() + durationMs : null;
    return s;
};

/**
 * A* 최단 시간 경로 탐색
 * @param start 출발 노드 id, @param goal 도착 노드 id
 * @param edgeLoad edgeId -> 해당 구간 주행 중인 차량 수 (혼잡 가중치)
 * @returns { edges:[edgeId], cost(초), length(m) } 또는 null
 */
export const findRoute = (start, goal, edgeLoad = new Map()) => {
    if (start == null || goal == null || !nodes.has(start) || !nodes.has(goal)) return null;
    if (start === goal) return { edges: [], cost: 0, length: 0 };
    const goalCoord = nodes.get(goal).coord;
    const h = (id) => haversine(nodes.get(id).coord, goalCoord) / MAX_SPEED_MS;

    const g = new Map([[start, 0]]);
    const cameBy = new Map();
    const open = [[h(start), start]]; // 이진 힙 [f, nodeId]
    const push = (item) => {
        open.push(item);
        let i = open.length - 1;
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (open[p][0] <= open[i][0]) break;
            [open[p], open[i]] = [open[i], open[p]];
            i = p;
        }
    };
    const pop = () => {
        const top = open[0];
        const last = open.pop();
        if (open.length) {
            open[0] = last;
            let i = 0;
            for (;;) {
                const l = 2 * i + 1, r = l + 1;
                let m = i;
                if (l < open.length && open[l][0] < open[m][0]) m = l;
                if (r < open.length && open[r][0] < open[m][0]) m = r;
                if (m === i) break;
                [open[m], open[i]] = [open[i], open[m]];
                i = m;
            }
        }
        return top;
    };

    const closed = new Set();
    while (open.length) {
        const [, cur] = pop();
        if (cur === goal) break;
        if (closed.has(cur)) continue;
        closed.add(cur);
        for (const eid of nodes.get(cur).out) {
            const e = edges[eid];
            if (segments[e.segId].blocked) continue;
            // 주행 시간 × (1 + 혼잡 가중치): 차량이 몰린 구간은 다른 길을 우선 탐색
            const load = edgeLoad.get(eid) || 0;
            const cost = (e.length / e.speed) * (1 + 0.25 * load) + 2; // +2초: 교차로 통과 페널티
            const ng = g.get(cur) + cost;
            if (ng < (g.get(e.to) ?? Infinity)) {
                g.set(e.to, ng);
                cameBy.set(e.to, eid);
                push([ng + h(e.to), e.to]);
            }
        }
    }
    if (!cameBy.has(goal)) return null;
    const route = [];
    let length = 0;
    for (let n = goal; n !== start;) {
        const eid = cameBy.get(n);
        route.push(eid);
        length += edges[eid].length;
        n = edges[eid].from;
    }
    route.reverse();
    return { edges: route, cost: g.get(goal), length };
};

// 경로(edge 배열)를 하나의 좌표열로 이어 붙임 (지도 표시용)
export const routeToCoords = (edgeIds, fromOffset = 0) => {
    const out = [];
    edgeIds.forEach((eid, i) => {
        const e = edges[eid];
        let coords = e.coords;
        if (i === 0 && fromOffset > 0) {
            const p = pointAlong(e, fromOffset);
            const k = e.cum.findIndex(c => c > fromOffset);
            coords = [p.coord, ...e.coords.slice(k < 0 ? e.coords.length : k)];
        }
        out.push(...(out.length ? coords.slice(1) : coords));
    });
    return out;
};

// edge 위 offset(m) 지점의 좌표와 진행 방향
export const pointAlong = (edge, offset) => {
    const d = Math.max(0, Math.min(edge.length, offset));
    let i = 1;
    while (i < edge.cum.length - 1 && edge.cum[i] < d) i++;
    const a = edge.coords[i - 1], b = edge.coords[i];
    const segLen = edge.cum[i] - edge.cum[i - 1] || 1;
    const t = (d - edge.cum[i - 1]) / segLen;
    return { coord: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], heading: bearing(a, b) };
};

/**
 * 실제 GPS 좌표를 가장 가까운 실제 도로 위로 보정 (맵 매칭)
 */
export const snapToNetwork = (lng, lat) => {
    const P = [lng, lat];
    const cosLat = Math.cos(toRad(lat));
    let best = P, bestD = Infinity;
    for (const s of segments) {
        if (!s.edgeIds.length) continue;
        for (let i = 1; i < s.coords.length; i++) {
            const A = s.coords[i - 1], B = s.coords[i];
            const ax = (B[0] - A[0]) * cosLat, ay = B[1] - A[1];
            const px = (P[0] - A[0]) * cosLat, py = P[1] - A[1];
            const ab2 = ax * ax + ay * ay;
            const t = ab2 ? Math.max(0, Math.min(1, (px * ax + py * ay) / ab2)) : 0;
            const dx = px - ax * t, dy = py - ay * t;
            const d = dx * dx + dy * dy;
            if (d < bestD) { bestD = d; best = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; }
        }
    }
    return best;
};
