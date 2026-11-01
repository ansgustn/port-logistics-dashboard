import { Server } from 'socket.io';
import {
    loadRoadNetwork, isLoaded, getSource, GATES, DEPOTS, nearestNode, findRoute, routeToCoords,
    pointAlong, getEdge, getNode, isEdgeBlocked, getSegment, getSegmentsForClient, getBlockedSegments,
    setSegmentBlocked, snapToNetwork
} from './roadNetwork.js';

let io;
let trucks = []; // 전체 트럭의 최신 상태 메모리

// ---------------------------------------------------------------
// 시뮬레이션 트럭: OpenStreetMap 실제 도로망 위를 A* 내비게이션 경로로 주행
//  - 배후단지(출발) → 터미널 게이트(도착) → 게이트 대기열 → 반출 후 배후단지 복귀를 반복
//  - 교차로(노드)와 교차로 사이 도로 형상(edge geometry)을 그대로 따라 이동
//  - 도로 통제(사고/공사) 발생 시 해당 구간을 지나는 차량은 즉시 우회 경로 재탐색
//  - 혼잡 구간은 경로 비용이 커져 주기적 재탐색 시 더 빠른 길로 갈아탐
//  SIM_TRUCKS: 시뮬레이션 대수 (0이면 끔), SIM_TIME_SCALE: 시뮬레이션 배속 (기본 3배속)
// ---------------------------------------------------------------
const SIM_TRUCKS = Number(process.env.SIM_TRUCKS ?? 40);
const TIME_SCALE = Number(process.env.SIM_TIME_SCALE ?? 3);
const TICK_MS = 1000;
const GAP_M = 14;                 // 앞차와의 최소 간격 (대기열 차량 간격)
const GATE_SERVICE_S = [25, 50];  // 게이트 1대 처리 시간 (시뮬레이션 초)
const REPLAN_EVERY_S = 20;        // 혼잡 반영 경로 재최적화 주기 (실제 초)
const INCIDENT_EVERY_S = 40;      // 돌발 도로 통제 발생 검사 주기 (실제 초)
const MAX_INCIDENTS = 2;
const COMPANIES = ['스마트 해운물류', '부산신항로지스', '한진특수수송', '현대글로벌물류'];

const gateState = new Map(); // code -> { gate, node, queue:[truckId], serviceUntil, served }
const depotNodes = new Map();
let tickCount = 0;
let lastIncidentCheck = Date.now();
const changedRoutes = new Set();

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const emitEvent = (type, message, extra = {}) => {
    if (io) io.emit('route_event', { id: Date.now() + Math.random(), type, message, time: new Date().toLocaleTimeString(), ...extra });
};

// edgeId -> 현재 그 구간 위의 시뮬레이션 차량 수 (경로 탐색 혼잡 가중치)
const computeEdgeLoad = () => {
    const load = new Map();
    for (const t of trucks) {
        if (t.isReal || !t.route) continue;
        const eid = t.route.edges[t.route.idx];
        if (eid != null) load.set(eid, (load.get(eid) || 0) + 1);
    }
    return load;
};

const remainingCost = (t) => {
    let s = 0;
    for (let i = t.route.idx; i < t.route.edges.length; i++) {
        const e = getEdge(t.route.edges[i]);
        s += e.length / e.speed;
    }
    return s;
};

const distanceLeft = (t) => {
    let d = 0;
    for (let i = t.route.idx; i < t.route.edges.length; i++) {
        const e = getEdge(t.route.edges[i]);
        d += i === t.route.idx ? e.length - t.route.offset : e.length;
        if (d > 2000) break;
    }
    return d;
};

const targetNodeOf = (t) => t.phase === 'TO_GATE' ? gateState.get(t.gateCode).node : depotNodes.get(t.depotCode);

const setRoute = (t, edgesList, reason) => {
    t.route = { edges: edgesList, idx: 0, offset: 0 };
    t.routeVersion = (t.routeVersion || 0) + 1;
    if (reason) {
        t.rerouteCount = (t.rerouteCount || 0) + 1;
        t.reroutedAt = Date.now();
        t.rerouteReason = reason;
    }
    changedRoutes.add(t.id);
};

/**
 * 현재 주행 중인 구간의 끝 교차로에서부터 목적지까지 경로를 다시 탐색해
 * [현재 구간, ...새 경로] 로 교체. 성공 시 true
 */
const replanFromCurrent = (t, reason, load = computeEdgeLoad()) => {
    const curEdgeId = t.route?.edges[t.route.idx];
    const goal = targetNodeOf(t);
    if (curEdgeId == null) {
        const r = findRoute(t.nodeAt, goal, load);
        if (!r) return false;
        setRoute(t, r.edges, reason);
        return true;
    }
    const cur = getEdge(curEdgeId);
    const r = findRoute(cur.to, goal, load);
    if (!r) return false;
    const offset = t.route.offset;
    setRoute(t, [curEdgeId, ...r.edges], reason);
    t.route.offset = offset;
    return true;
};

const placeTruck = (t) => {
    const eid = t.route?.edges[t.route.idx];
    if (eid == null) {
        const n = getNode(t.nodeAt);
        if (n) [t.longitude, t.latitude] = n.coord;
        return;
    }
    const p = pointAlong(getEdge(eid), t.route.offset);
    [t.longitude, t.latitude] = p.coord;
    t.heading = p.heading;
};

const assignTrip = (t) => {
    // 귀로 → 다음 반입 게이트 지정 / 게이트 반출 → 배후단지 복귀
    if (t.phase === 'RETURN') {
        t.phase = 'TO_GATE';
        t.gateCode = pick(GATES).code;
    } else {
        t.phase = 'RETURN';
        t.depotCode = pick(DEPOTS).code;
    }
    const r = findRoute(t.nodeAt, targetNodeOf(t), computeEdgeLoad());
    if (r && r.edges.length) setRoute(t, r.edges);
    else t.route = { edges: [], idx: 0, offset: 0 };
};

const initializeSimTrucks = () => {
    trucks = trucks.filter(t => t.isReal);
    for (const g of GATES) gateState.set(g.code, { gate: g, node: nearestNode(g.lng, g.lat), queue: [], serviceUntil: 0, served: 0, waitSamples: [] });
    for (const d of DEPOTS) depotNodes.set(d.code, nearestNode(d.lng, d.lat));

    for (let i = 0; i < SIM_TRUCKS; i++) {
        const depot = pick(DEPOTS), gate = pick(GATES);
        const toGate = Math.random() < 0.7;
        const t = {
            id: `SIM-${String(i + 1).padStart(3, '0')}`,
            truck_number: `부산 ${90 + (i % 9)}사 ${2000 + i}`,
            driver_name: `시뮬레이션 기사_${i + 1}`,
            company: COMPANIES[i % COMPANIES.length],
            isReal: false,
            phase: toGate ? 'TO_GATE' : 'RETURN',
            gateCode: gate.code,
            depotCode: depot.code,
            speedFactor: 0.75 + Math.random() * 0.25,
            status: 'MOVING',
            stoppedSince: null,
            holdUntil: 0,
            nextReplanAt: Date.now() + Math.random() * REPLAN_EVERY_S * 1000,
            heading: 0
        };
        const from = toGate ? depotNodes.get(depot.code) : gateState.get(gate.code).node;
        t.nodeAt = from;
        const r = findRoute(from, targetNodeOf(t));
        if (!r || !r.edges.length) continue;
        setRoute(t, r.edges);
        // 실제 도로 경로 위의 임의 지점에서 시작 (출발 직후~도착 직전)
        t.route.idx = Math.floor(Math.random() * r.edges.length * 0.9);
        t.route.offset = Math.random() * getEdge(r.edges[t.route.idx]).length;
        placeTruck(t);
        trucks.push(t);
    }
    console.log(`🚚 시뮬레이션 트럭 ${trucks.filter(t => !t.isReal).length}대 실제 도로망 배치 완료 (${TIME_SCALE}배속)`);
};

const holdTruck = (t, simSeconds) => {
    t.holdUntil = Date.now() + (simSeconds / TIME_SCALE) * 1000;
};

// 대기열 차량을 게이트 앞 도로 위에 앞차 간격(GAP_M)만큼 뒤로 줄 세움
const layoutQueue = (gs) => {
    gs.queue.forEach((id, pos) => {
        const t = trucks.find(x => x.id === id);
        if (!t || !t.route.edges.length) return;
        let back = pos * GAP_M;
        let idx = t.route.edges.length - 1;
        while (idx > 0 && back > getEdge(t.route.edges[idx]).length) {
            back -= getEdge(t.route.edges[idx]).length;
            idx--;
        }
        const e = getEdge(t.route.edges[idx]);
        t.route.idx = idx;
        t.route.offset = Math.max(0, e.length - back);
        placeTruck(t);
    });
};

const processGates = () => {
    const now = Date.now();
    for (const gs of gateState.values()) {
        if (gs.queue.length && now >= gs.serviceUntil) {
            if (gs.serviceUntil !== 0) {
                // 선두 차량 게이트 통과(반출) → 배후단지로 복귀 경로 탐색
                const id = gs.queue.shift();
                const t = trucks.find(x => x.id === id);
                if (t) {
                    gs.served++;
                    gs.waitSamples = [...gs.waitSamples, (now - t.queuedAt) / 1000].slice(-20);
                    t.nodeAt = gs.node;
                    assignTrip(t);
                    t.stoppedSince = null;
                }
            }
            const [lo, hi] = GATE_SERVICE_S;
            gs.serviceUntil = gs.queue.length ? now + ((lo + Math.random() * (hi - lo)) / TIME_SCALE) * 1000 : 0;
        }
        layoutQueue(gs);
    }
};

const arrive = (t) => {
    const last = t.route.edges[t.route.edges.length - 1];
    t.nodeAt = last != null ? getEdge(last).to : t.nodeAt;
    if (t.phase === 'TO_GATE') {
        const gs = gateState.get(t.gateCode);
        t.phase = 'QUEUE';
        t.queuedAt = Date.now();
        gs.queue.push(t.id);
        if (!gs.serviceUntil) gs.serviceUntil = Date.now() + (GATE_SERVICE_S[0] / TIME_SCALE) * 1000;
    } else {
        assignTrip(t);
    }
};

const simulateMovement = () => {
    const now = Date.now();
    const dt = (TICK_MS / 1000) * TIME_SCALE;
    let load = computeEdgeLoad();

    // 같은 구간 위 차량을 진행 거리순으로 정렬해 앞차 추돌 방지(차간 거리 유지)
    const onEdge = new Map();
    for (const t of trucks) {
        if (t.isReal || !t.route || t.phase === 'QUEUE') continue;
        const eid = t.route.edges[t.route.idx];
        if (eid == null) continue;
        if (!onEdge.has(eid)) onEdge.set(eid, []);
        onEdge.get(eid).push(t);
    }
    for (const t of trucks) {
        if (t.isReal || !t.route || t.phase === 'QUEUE') continue;
        let moved = 0;

        if (t.holdUntil <= now) {
            // 혼잡 반영 주기적 재최적화 (내비게이션의 "더 빠른 경로 안내")
            if (now >= t.nextReplanAt && t.route.edges.length) {
                t.nextReplanAt = now + REPLAN_EVERY_S * 1000;
                const before = remainingCost(t);
                const curEdgeId = t.route.edges[t.route.idx];
                const r = findRoute(getEdge(curEdgeId).to, targetNodeOf(t), load);
                const oldRest = t.route.edges.slice(t.route.idx + 1).join(',');
                if (r && r.edges.join(',') !== oldRest) {
                    const curE = getEdge(curEdgeId);
                    const after = (curE.length - t.route.offset) / curE.speed + r.cost;
                    if (after < before * 0.9 && before - after > 20) {
                        const offset = t.route.offset;
                        setRoute(t, [curEdgeId, ...r.edges], '혼잡 회피 최적 경로');
                        t.route.offset = offset;
                        emitEvent('OPTIMIZE', `${t.truck_number} 혼잡 구간 회피 — 더 빠른 경로로 변경 (약 ${Math.round((before - after) / 60 * 10) / 10}분 단축)`, { truck_id: t.id });
                    }
                }
            }

            let budget = getEdge(t.route.edges[t.route.idx] ?? -1)?.speed * t.speedFactor * dt || 0;
            while (budget > 0 && t.route.idx < t.route.edges.length) {
                const eid = t.route.edges[t.route.idx];
                const e = getEdge(eid);
                // 앞차/대기열 꼬리까지 남은 거리 제한
                let limit = e.length;
                for (const o of onEdge.get(eid) || []) {
                    if (o !== t && o.route.offset > t.route.offset) limit = Math.min(limit, o.route.offset - GAP_M);
                }
                const step = Math.max(0, Math.min(budget, limit - t.route.offset));
                t.route.offset += step;
                moved += step;
                budget -= step;
                if (t.route.offset < e.length - 0.01) break; // 앞차에 막혀 정지하거나 구간 내 이동 완료

                // 구간 끝(교차로) 도달
                if (t.route.idx === t.route.edges.length - 1) {
                    t.route.idx++;
                    break;
                }
                const nextId = t.route.edges[t.route.idx + 1];
                if (isEdgeBlocked(nextId)) {
                    // 다음 구간이 통제됨 → 교차로에서 우회 경로 재탐색
                    if (replanFromCurrent(t, '도로 통제 우회', load)) {
                        emitEvent('REROUTE', `${t.truck_number} 통제 구간 앞 교차로에서 우회 경로로 재탐색`, { truck_id: t.id });
                        continue;
                    }
                    break; // 우회로 없음 → 교차로에서 대기
                }
                const nextLead = (onEdge.get(nextId) || []).reduce((m, o) => Math.min(m, o.route.offset), Infinity);
                if (nextLead < GAP_M) break; // 진입 구간 꼬리 막힘
                t.route.idx++;
                t.route.offset = 0;
                // 3갈래 이상 교차로 진입 시 일정 확률로 신호 대기
                if (getNode(e.to).out.length >= 3 && Math.random() < 0.12) {
                    holdTruck(t, 8 + Math.random() * 25);
                    break;
                }
                const ne = getEdge(nextId);
                budget = Math.min(budget, ne.speed * t.speedFactor * dt);
            }
            // 게이트 대기열 꼬리에 닿으면 대기열 합류 (대기열은 게이트 앞 도로 위로 줄 세움)
            const queueLen = t.phase === 'TO_GATE' ? gateState.get(t.gateCode).queue.length * GAP_M : 0;
            const reachedQueue = queueLen > 0 && distanceLeft(t) <= queueLen + 1;
            if (t.route.idx >= t.route.edges.length || reachedQueue) {
                arrive(t);
                load = computeEdgeLoad();
            }
        }

        // 상태 판정: 멈춘 지 30초 미만 = 신호 대기, 30초 이상 = 병목
        if (moved > 0.5) {
            t.status = 'MOVING';
            t.stoppedSince = null;
        } else {
            t.stoppedSince = t.stoppedSince || now;
            t.status = (now - t.stoppedSince) / 1000 >= 30 ? 'BOTTLENECK' : 'STOPPED_SIGNAL';
        }
        if (t.phase !== 'QUEUE') placeTruck(t);
    }

    // 게이트 대기열 차량 상태
    processGates();
    for (const gs of gateState.values()) {
        for (const id of gs.queue) {
            const t = trucks.find(x => x.id === id);
            if (!t) continue;
            t.stoppedSince = t.stoppedSince || now;
            t.status = (now - t.stoppedSince) / 1000 >= 30 ? 'BOTTLENECK' : 'STOPPED_SIGNAL';
        }
    }
};

// ---------------- 도로 통제(돌발 상황) ----------------
const blockSegment = (segId, reason, durationMs) => {
    const seg = setSegmentBlocked(segId, true, reason, durationMs);
    if (!seg) return;
    const blockedEdges = new Set(seg.edgeIds);
    const load = computeEdgeLoad();
    let rerouted = 0, stuck = 0;
    for (const t of trucks) {
        if (t.isReal || !t.route || t.phase === 'QUEUE') continue;
        const rest = t.route.edges.slice(t.route.idx + 1);
        if (!rest.some(eid => blockedEdges.has(eid))) continue;
        if (replanFromCurrent(t, `${seg.name || '도로'} 통제 우회`, load)) rerouted++;
        else stuck++;
    }
    emitEvent('INCIDENT', `🚧 ${seg.name || '이름 없는 도로'} 통제 (${reason}) — ${rerouted}대 우회 경로 안내${stuck ? `, ${stuck}대 우회로 없음(대기)` : ''}`, { segment_id: segId });
};

const unblockSegment = (segId, why = '통제 해제') => {
    const seg = setSegmentBlocked(segId, false);
    if (!seg) return;
    emitEvent('CLEARED', `✅ ${seg.name || '이름 없는 도로'} ${why} — 정상 경로 재개`, { segment_id: segId });
    // 해제 직후 모든 차량이 원래 최적 경로를 다시 검토하도록 재탐색 시각 앞당김
    for (const t of trucks) if (!t.isReal) t.nextReplanAt = Math.min(t.nextReplanAt, Date.now() + Math.random() * 3000);
};

const manageIncidents = () => {
    const now = Date.now();
    for (const b of getBlockedSegments()) if (b.until && b.until <= now) unblockSegment(b.id);
    if (now - lastIncidentCheck < INCIDENT_EVERY_S * 1000) return;
    lastIncidentCheck = now;
    if (getBlockedSegments().length >= MAX_INCIDENTS || Math.random() < 0.3) return;

    // 2대 이상이 앞으로 지나갈 예정인 구간 중 하나에 돌발 통제 발생 (게이트 직전 구간 제외)
    const gateNodes = new Set([...gateState.values()].map(g => g.node));
    const upcoming = new Map();
    for (const t of trucks) {
        if (t.isReal || !t.route || t.phase === 'QUEUE') continue;
        for (const eid of t.route.edges.slice(t.route.idx + 2, t.route.idx + 12)) {
            const e = getEdge(eid);
            if (gateNodes.has(e.to) || gateNodes.has(e.from) || e.length < 80) continue;
            upcoming.set(e.segId, (upcoming.get(e.segId) || 0) + 1);
        }
    }
    // 교량·게이트 진입로처럼 우회로가 없는 구간은 돌발 통제 대상에서 제외 (모든 출발-게이트 쌍이 계속 연결되는지 확인)
    const pairs = [];
    for (const d of depotNodes.values()) for (const gs of gateState.values()) pairs.push([d, gs.node], [gs.node, d]);
    const candidates = [...upcoming.entries()].filter(([, c]) => c >= 2).sort(() => Math.random() - 0.5);
    const segId = candidates.map(([id]) => id).find(id => {
        setSegmentBlocked(id, true);
        const ok = pairs.every(([a, b]) => findRoute(a, b));
        setSegmentBlocked(id, false);
        return ok;
    });
    if (segId == null) return;
    const reason = pick(['교통사고', '도로 공사', '컨테이너 낙하물', '차량 고장']);
    blockSegment(segId, reason, (90 + Math.random() * 90) * 1000);
};

// ---------------- 클라이언트 전송 ----------------
const truckForClient = (t) => {
    const base = {
        id: t.id, truck_number: t.truck_number, driver_name: t.driver_name, company: t.company,
        longitude: t.longitude, latitude: t.latitude, status: t.status, isReal: !!t.isReal,
        heading: t.heading || 0, prediction: t.prediction
    };
    if (t.isReal) return base;
    let remaining = 0, eta = 0;
    if (t.route) {
        for (let i = t.route.idx; i < t.route.edges.length; i++) {
            const e = getEdge(t.route.edges[i]);
            const d = i === t.route.idx ? e.length - t.route.offset : e.length;
            remaining += d;
            eta += d / (e.speed * t.speedFactor);
        }
    }
    const curEdge = t.route?.edges[t.route.idx];
    return {
        ...base,
        phase: t.phase,
        destination: t.phase === 'RETURN' ? DEPOTS.find(d => d.code === t.depotCode)?.name : gateState.get(t.gateCode)?.gate.name,
        gate_code: t.gateCode,
        road_name: curEdge != null ? getEdge(curEdge).name : '',
        remaining_m: Math.round(remaining),
        eta_s: Math.round(eta),
        reroute_count: t.rerouteCount || 0,
        rerouted: !!t.reroutedAt && Date.now() - t.reroutedAt < 20000,
        reroute_reason: t.rerouteReason || null,
        routeVersion: t.routeVersion || 0
    };
};

const routeForClient = (t) => ({
    id: t.id,
    routeVersion: t.routeVersion || 0,
    path: t.route && t.route.edges.length ? routeToCoords(t.route.edges.slice(t.route.idx), t.route.offset) : []
});

const gateStatusForClient = () => [...gateState.values()].map(gs => ({
    code: gs.gate.code, name: gs.gate.name,
    position: getNode(gs.node)?.coord || [gs.gate.lng, gs.gate.lat],
    queue: gs.queue.map((id, pos) => {
        const t = trucks.find(x => x.id === id);
        return { id, truck_number: t?.truck_number, company: t?.company, position: pos + 1, wait_s: t ? Math.round((Date.now() - t.queuedAt) / 1000) : 0 };
    }),
    served: gs.served,
    avg_wait_s: gs.waitSamples.length ? Math.round(gs.waitSamples.reduce((a, b) => a + b, 0) / gs.waitSamples.length) : 0
}));

const networkInfo = () => ({ source: getSource(), segments: getSegmentsForClient(), gates: GATES, depots: DEPOTS, timeScale: TIME_SCALE });

// 외부(iOS/PWA 앱 등)에서 들어온 실제 트럭 데이터를 메모리에 주입
export const updateRealTruck = (data) => {
    const truckId = data.truck_id || data.truck_number || 'UNKNOWN_TRUCK';
    const existingIndex = trucks.findIndex(t => t.id === truckId || t.truck_number === data.truck_number);
    const [snappedLng, snappedLat] = data.corrected_gps || data.raw_gps.coordinates;

    let rawStatus = data.status || 'MOVING';
    let stoppedSince = existingIndex >= 0 ? (trucks[existingIndex].stoppedSince || null) : null;
    let calculatedStatus = rawStatus;

    if (rawStatus === 'WAITING' || rawStatus === 'STOPPED' || rawStatus === 'STOPPED_SIGNAL' || rawStatus === 'BOTTLENECK') {
        if (!stoppedSince) {
            stoppedSince = Date.now();
        }
        const dwellSeconds = (Date.now() - stoppedSince) / 1000;

        // 30초 미만 일시 정차는 단순 신호 대기(STOPPED_SIGNAL), 30초 이상 연속 정차는 항만 병목(BOTTLENECK)
        if (dwellSeconds < 30) {
            calculatedStatus = 'STOPPED_SIGNAL';
        } else {
            calculatedStatus = 'BOTTLENECK';
        }
    } else {
        stoppedSince = null;
        calculatedStatus = 'MOVING';
    }

    const realTruck = {
        id: truckId,
        driver_name: data.driver_name || data.driverName || '김항만',
        truck_number: data.truck_number || data.truckNumber || truckId,
        company: data.company || '스마트 해운물류',
        longitude: snappedLng,
        latitude: snappedLat,
        status: calculatedStatus,
        stoppedSince,
        isReal: true,
        lastUpdated: Date.now(),
        prediction: data.prediction
    };

    if (existingIndex >= 0) {
        trucks[existingIndex] = { ...trucks[existingIndex], ...realTruck };
    } else {
        trucks.push(realTruck);
    }

    // 브로드캐스트는 아래 1초 주기 타이머에서 일괄 전송합니다.
    // (센서 수신마다 즉시 전송하면 초당 수십 번 화면이 갱신되어 지도 애니메이션이 끊김)
};

// 실제 도로망이 로드되었으면 실제 도로 위로, 아니면 원좌표 그대로
export const snapToRoad = (lng, lat) => isLoaded() ? snapToNetwork(lng, lat) : [lng, lat];

export const initSocket = (httpServer) => {
    io = new Server(httpServer, {
        cors: {
            origin: "*", // 프론트엔드에서의 접근 허용
            methods: ["GET", "POST"]
        }
    });

    loadRoadNetwork().then((ok) => {
        if (ok && SIM_TRUCKS > 0) initializeSimTrucks();
        if (ok) io.emit('road_network', networkInfo());
    });

    io.on('connection', (socket) => {
        console.log(`📡 Dashboard Client Connected: ${socket.id}`);

        // 처음 접속 시 도로망·전체 경로·현재 상태 전송
        if (isLoaded()) {
            socket.emit('road_network', networkInfo());
            socket.emit('truck_routes', trucks.filter(t => !t.isReal).map(routeForClient));
        }
        socket.emit('truck_locations', trucks.map(truckForClient));

        // 관제 센터에서 도로 구간 클릭 → 통제/해제 토글
        socket.on('toggle_road_block', ({ segmentId } = {}) => {
            const seg = getSegment(segmentId);
            if (!seg) return;
            if (seg.blocked) unblockSegment(segmentId, '관제 센터 통제 해제');
            else blockSegment(segmentId, '관제 센터 수동 통제', 180000);
            io.emit('road_incidents', getBlockedSegments());
        });

        // 관제 센터 우회/배차 승인 명령 처리
        socket.on('dispatch_action', (data) => {
            console.log(`📢 관제 센터 우회 명령 수신:`, data);
            io.emit('dispatch_reroute', {
                terminal_code: data?.terminal_code || 'PNIT',
                message: `[AI 관제 센터] ${data?.terminal_code || 'PNIT'} B게이트 우회 패스트트랙 경로가 지정되었습니다.`,
                timestamp: new Date().toISOString()
            });
        });

        socket.on('disconnect', () => {
            console.log(`🔌 Client Disconnected: ${socket.id}`);
        });
    });

    // 1초마다 시뮬레이션 및 만료된 실시간 기사 수거(Stale Pruning) 후 브로드캐스트
    setInterval(() => {
        if (isLoaded()) {
            manageIncidents();
            simulateMovement();
        }

        // 20초 동안 신호가 끊긴 실제 기사는 맵에서 수거하여 고스트 병목 현상 방지
        const now = Date.now();
        trucks = trucks.filter(t => !t.isReal || (now - t.lastUpdated < 20000));

        io.emit('truck_locations', trucks.map(truckForClient));
        io.emit('road_incidents', getBlockedSegments());
        io.emit('gate_status', gateStatusForClient());
        // 경로는 바뀐 차량만, 그리고 5초마다 지나온 구간을 잘라낸 최신 경로를 전체 전송
        tickCount++;
        const routeTrucks = tickCount % 5 === 0 ? trucks.filter(t => !t.isReal) : trucks.filter(t => changedRoutes.has(t.id));
        if (routeTrucks.length) io.emit('truck_routes', routeTrucks.map(routeForClient));
        changedRoutes.clear();
    }, TICK_MS);
};

export const getIo = () => io;
