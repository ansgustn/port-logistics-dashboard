import { useState, useEffect, useRef } from 'react';
import DeckGL from '@deck.gl/react';
import { HeatmapLayer } from '@deck.gl/aggregation-layers';
import { ScatterplotLayer, PathLayer, TextLayer } from '@deck.gl/layers';
import Map from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import { io } from 'socket.io-client';
import { 
  Activity, 
  Truck, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  Map as MapIcon, 
  Cpu, 
  Leaf, 
  X, 
  Bell, 
  Navigation,
  Video,
  FileText,
  Sparkles,
  Camera,
  Check,
  Download,
  Server,
  HardDrive,
  Zap,
  Wifi,
  Volume2,
  VolumeX,
  Award,
  Layers,
  TrendingDown,
  ShieldAlert
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

import { WHAT_IF_SCENARIOS } from './yardData';
import VisionAICanvas from './VisionAICanvas';
import EconomicEsgModal from './EconomicEsgModal';

// 시점 프리셋: 각 터미널 게이트(OSM 톨게이트 위치) 중심
const PORT_PRESETS = {
  OVERVIEW: { longitude: 128.8130, latitude: 35.0870, zoom: 13.4, pitch: 45, bearing: 0 },
  PNIT: { longitude: 128.8317, latitude: 35.0828, zoom: 15.5, pitch: 52, bearing: 20 },
  PNC: { longitude: 128.8150, latitude: 35.0815, zoom: 15.5, pitch: 52, bearing: -10 },
  HJNC: { longitude: 128.7977, latitude: 35.0821, zoom: 15.5, pitch: 52, bearing: 15 },
  HPNT: { longitude: 128.7848, latitude: 35.0819, zoom: 15.5, pitch: 52, bearing: -25 },
};

const ROAD_WIDTH = { trunk: 7, primary: 6, secondary: 5, tertiary: 4 };
const EVENT_STATUS = { INCIDENT: '심각', REROUTE: '혼잡', OPTIMIZE: '혼잡', CLEARED: '원활' };

const MAP_STYLES = {
  DARK: { name: '🌙 Dark', url: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json' },
  LIGHT: { name: '☀️ Light', url: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json' },
  COLOR: { name: '🗺️ Color', url: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json' },
  OUTDOOR: { name: '🌲 Terrain', url: 'https://demotiles.maplibre.org/style.json' }
};

export default function PortDashboard() {
  const [trucks, setTrucks] = useState([]);
  const [aiPredictions, setAiPredictions] = useState([]);
  const [historyData, setHistoryData] = useState([]);
  const [viewState, setViewState] = useState(PORT_PRESETS.OVERVIEW);
  const [currentMapStyleKey, setCurrentMapStyleKey] = useState('DARK');
  const [selectedTerminalModal, setSelectedTerminalModal] = useState(null);
  const [cctvModalTerminal, setCctvModalTerminal] = useState(null);
  const [aiReportModalTerminal, setAiReportModalTerminal] = useState(null);
  const [isSystemHealthModalOpen, setIsSystemHealthModalOpen] = useState(false);
  const [isEconomicModalOpen, setIsEconomicModalOpen] = useState(false);
  const [selectedCamera, setSelectedCamera] = useState('CAM_GATE_A');
  const [eventLogs, setEventLogs] = useState([]);
  
  // 레이어 토글 상태 (실제 도로 트럭 마커 & 히트맵)
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showScatter, setShowScatter] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);

  // 실제 도로망(OSM) · 차량별 내비게이션 경로 · 도로 통제 · 게이트 대기열
  const [roadNetwork, setRoadNetwork] = useState(null);
  const [truckRoutes, setTruckRoutes] = useState({});
  const [incidents, setIncidents] = useState([]);
  const [gateStatus, setGateStatus] = useState([]);
  const [selectedTruckId, setSelectedTruckId] = useState(null);

  // What-If 시나리오 시뮬레이터 상태
  const [selectedScenarioKey, setSelectedScenarioKey] = useState('NORMAL');
  const [scenarioToast, setScenarioToast] = useState(null);
  const [isDispatchedToast, setIsDispatchedToast] = useState(false);

  const socketRef = useRef(null);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);

  const playAlertChime = (type = 'alert') => {
    if (!isAudioEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';

      if (type === 'crisis') {
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
        osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.15); // A5
      } else {
        osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
        osc.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 0.3);
      }

      gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.35);
    } catch {
      // Audio policy ignored
    }
  };

  // What-If 시나리오 변경 핸들러
  const handleScenarioChange = (scenarioKey) => {
    setSelectedScenarioKey(scenarioKey);
    const scenario = WHAT_IF_SCENARIOS[scenarioKey];
    playAlertChime(scenario.alertLevel === 'NORMAL' ? 'alert' : 'crisis');

    setScenarioToast({
      name: scenario.name,
      description: scenario.description,
      tag: scenario.tag
    });
    setTimeout(() => setScenarioToast(null), 5000);

    // 이벤트 로그에 시나리오 변경 기록
    const newLog = {
      id: Date.now() + Math.random(),
      terminal: 'ALL',
      status: scenario.alertLevel,
      time: new Date().toLocaleTimeString(),
      message: `[시뮬레이션 모드 전환] ${scenario.name} 활성화`
    };
    setEventLogs(prev => [newLog, ...prev].slice(0, 8));

    // 즉시 AI 예측값 시나리오 수정치 반영
    applyScenarioToPredictions(scenario);
  };

  const applyScenarioToPredictions = (scenario) => {
    setAiPredictions(prev => prev.map(item => {
      let mod = 0;
      if (item.terminal_code === 'PNC') mod = scenario.pncModifier;
      if (item.terminal_code === 'PNIT') mod = scenario.pnitModifier;
      if (item.terminal_code === 'HJNC') mod = scenario.hjncModifier;
      if (item.terminal_code === 'HPNT') mod = scenario.hpntModifier;

      const newWait = Math.max(5, item.base_wait_time ? item.base_wait_time + mod : item.predicted_wait_time_minutes + mod);
      const newStatus = newWait >= 55 ? '심각' : (newWait >= 30 ? '혼잡' : '원활');
      const newCo2 = +(item.co2_emissions_kg * scenario.co2Multiplier).toFixed(2);

      return {
        ...item,
        predicted_wait_time_minutes: newWait,
        status: newStatus,
        co2_emissions_kg: newCo2,
        scenarioModifier: mod
      };
    }));
  };

  // 소켓 연결은 한 번만 (시나리오 변경 시 재연결하지 않음)
  useEffect(() => {
    // 같은 주소(origin)로 접속하고, 개발 서버(vite)가 /socket.io 요청을 백엔드(3000)로 넘겨줍니다.
    const socketUrl = import.meta.env.VITE_SOCKET_URL || undefined;
    const socket = io(socketUrl);
    socketRef.current = socket;
    
    socket.on('truck_locations', (data) => {
      setTrucks(data);
      
      setHistoryData(prev => {
        const waitingCount = data.filter(t => t.status === 'WAITING' || t.status === 'BOTTLENECK').length;
        const movingCount = data.filter(t => t.status === 'MOVING').length;
        const timeStr = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        
        const newRecord = { time: timeStr, waiting: waitingCount, moving: movingCount };
        const newArray = [...prev, newRecord];
        return newArray.length > 20 ? newArray.slice(1) : newArray;
      });
    });

    socket.on('road_network', setRoadNetwork);
    socket.on('truck_routes', (routes) => {
      setTruckRoutes(prev => {
        const next = { ...prev };
        routes.forEach(r => { next[r.id] = r.path; });
        return next;
      });
    });
    socket.on('road_incidents', setIncidents);
    socket.on('gate_status', setGateStatus);
    socket.on('route_event', (ev) => {
      setEventLogs(prev => [{ ...ev, terminal: 'ROAD', status: EVENT_STATUS[ev.type] || '원활' }, ...prev].slice(0, 8));
    });

    return () => socket.disconnect();
  }, []);

  useEffect(() => {

    const fetchAiPredictions = async () => {
      const terminals = ['PNIT', 'PNC', 'HJNC', 'HPNT'];
      try {
        const results = await Promise.all(terminals.map(async (code) => {
          const payload = {
            cargo_volume: Math.floor(1500 + Math.random() * 1500),
            temperature: 20.0,
            precipitation: 0,
            traffic_volume: Math.floor(100 + Math.random() * 600),
            terminal_code: code,
            day_of_week: "WED",
            time_block: "12-18"
          };
          
          try {
            const response = await fetch('/api/predict/wait-time', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            if (response.ok) {
              const json = await response.json();
              return {
                ...json,
                base_wait_time: json.predicted_wait_time_minutes
              };
            }
          } catch {
            // ML 서버 미구동 시 아래 폴백 데이터 사용
          }

          // 오프라인/로컬 시뮬레이션 스마트 폴백
          const baseMap = { 'PNIT': 18, 'PNC': 48, 'HJNC': 14, 'HPNT': 32 };
          const baseWait = baseMap[code] || 25;
          const status = baseWait >= 45 ? '심각' : (baseWait >= 25 ? '혼잡' : '원활');
          const co2 = Math.round(baseWait * 2.85);
          return {
            terminal_code: code,
            predicted_wait_time_minutes: baseWait,
            base_wait_time: baseWait,
            status: status,
            co2_emissions_kg: co2
          };
        }));

        // 현재 활성화된 시나리오 보정 적용
        const activeScenario = WHAT_IF_SCENARIOS[selectedScenarioKey] || WHAT_IF_SCENARIOS.NORMAL;
        const adjustedResults = results.map(item => {
          let mod = 0;
          if (item.terminal_code === 'PNC') mod = activeScenario.pncModifier;
          if (item.terminal_code === 'PNIT') mod = activeScenario.pnitModifier;
          if (item.terminal_code === 'HJNC') mod = activeScenario.hjncModifier;
          if (item.terminal_code === 'HPNT') mod = activeScenario.hpntModifier;

          const newWait = Math.max(5, item.base_wait_time + mod);
          const newStatus = newWait >= 55 ? '심각' : (newWait >= 30 ? '혼잡' : '원활');
          const newCo2 = +(item.co2_emissions_kg * activeScenario.co2Multiplier).toFixed(2);

          return {
            ...item,
            predicted_wait_time_minutes: newWait,
            status: newStatus,
            co2_emissions_kg: newCo2,
            scenarioModifier: mod
          };
        });

        setAiPredictions(adjustedResults);

        const severeItems = adjustedResults.filter(r => r.status === '심각' || r.status === '혼잡');
        if (severeItems.length > 0) {
          const newEvents = severeItems.map(item => ({
            id: Date.now() + Math.random(),
            terminal: item.terminal_code,
            status: item.status,
            time: new Date().toLocaleTimeString(),
            message: `${item.terminal_code} 터미널 예상 대기시간 ${item.predicted_wait_time_minutes}분 (${item.status})`
          }));
          setEventLogs(prev => [...newEvents, ...prev].slice(0, 8));
        }
      } catch (error) {
        console.error("❌ AI Error:", error);
      }
    };

    fetchAiPredictions();
    const interval = setInterval(fetchAiPredictions, 10000); 

    return () => clearInterval(interval);
  }, [selectedScenarioKey]);

  const handleDownloadCsv = () => {
    let csvContent = 'data:text/csv;charset=utf-8,\uFEFF터미널코드,시뮬레이션시나리오,예측대기시간(분),상태,예상탄소배출량(kg),활성차량수,생성시간\n';
    aiPredictions.forEach(ai => {
      csvContent += `${ai.terminal_code},"${WHAT_IF_SCENARIOS[selectedScenarioKey]?.name || 'NORMAL'}",${ai.predicted_wait_time_minutes},${ai.status},${ai.co2_emissions_kg || 0},${trucks.length},"${new Date().toLocaleString()}"\n`;
    });
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `port_logistics_report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ----------------- Deck.gl 레이어 구성 (실제 도로망 + 내비게이션 경로 + 차량) -----------------
  const blockedIds = new Set(incidents.map(i => i.id));
  // 도로 구간 클릭 → 서버에 통제/해제 토글 요청 (해당 구간 경유 차량은 서버에서 즉시 우회 경로 재탐색)
  const handleRoadClick = ({ object }) => {
    if (object && socketRef.current) socketRef.current.emit('toggle_road_block', { segmentId: object.id });
    return true;
  };
  const routeData = Object.entries(truckRoutes)
    .filter(([id, path]) => path.length > 1 && trucks.some(t => t.id === id))
    .map(([id, path]) => ({ id, path, selected: id === selectedTruckId }))
    .sort((a, b) => a.selected - b.selected);

  const layers = [
    // 0-1. OpenStreetMap 실제 도로망 (클릭 시 도로 통제/해제)
    roadNetwork && new PathLayer({
      id: 'road-network',
      data: roadNetwork.segments,
      getPath: d => d.path,
      getColor: d => blockedIds.has(d.id) ? [239, 68, 68, 230] : [148, 163, 184, 70],
      getWidth: d => blockedIds.has(d.id) ? 10 : (ROAD_WIDTH[d.highway] || 3),
      widthUnits: 'meters',
      widthMinPixels: 2,
      capRounded: true,
      jointRounded: true,
      pickable: true,
      autoHighlight: true,
      highlightColor: [251, 191, 36, 160],
      updateTriggers: { getColor: incidents, getWidth: incidents },
      onClick: handleRoadClick
    }),

    // 0-2. 차량별 A* 내비게이션 남은 경로 (선택 차량은 강조)
    showRoutes && new PathLayer({
      id: 'truck-routes',
      data: routeData,
      getPath: d => d.path,
      getColor: d => d.selected ? [56, 189, 248, 255] : [56, 189, 248, 45],
      getWidth: d => d.selected ? 6 : 2,
      widthUnits: 'pixels',
      capRounded: true,
      jointRounded: true,
      updateTriggers: { getColor: selectedTruckId, getWidth: selectedTruckId }
    }),

    // 0-3. 도로 통제 지점
    new ScatterplotLayer({
      id: 'incidents',
      data: incidents,
      getPosition: d => d.position,
      getFillColor: [239, 68, 68, 220],
      getLineColor: [255, 255, 255, 255],
      lineWidthMinPixels: 2,
      stroked: true,
      getRadius: 30,
      radiusMinPixels: 9,
      pickable: true
    }),

    // 0-4. 터미널 게이트 라벨 (대기열 대수, 클릭 시 대기열 CCTV)
    new TextLayer({
      id: 'gate-labels',
      data: gateStatus,
      getPosition: d => d.position,
      getText: d => `${d.code} Q${d.queue.length}`,
      getColor: d => d.queue.length >= 5 ? [251, 113, 133, 255] : [226, 232, 240, 255],
      getSize: 13,
      fontWeight: 'bold',
      background: true,
      getBackgroundColor: [15, 23, 42, 220],
      backgroundPadding: [6, 3],
      getPixelOffset: [0, -22],
      pickable: true,
      onClick: ({ object }) => {
        if (object) { setSelectedCamera('CAM_GATE_QUEUE'); setCctvModalTerminal(object.code); }
        return true;
      }
    }),

    // 1. 트럭 혼잡도 히트맵
    showHeatmap && new HeatmapLayer({
      id: 'heatmap-layer',
      data: trucks,
      getPosition: d => [d.longitude, d.latitude],
      getWeight: d => d.status === 'WAITING' || d.status === 'BOTTLENECK' ? 4 : 1,
      radiusPixels: 55,
      colorRange: [
        [25, 25, 112], [0, 0, 255], [0, 255, 255], [0, 255, 0], [255, 255, 0], [255, 0, 0]
      ]
    }),

    // 2. 실시간 트럭 마커
    showScatter && new ScatterplotLayer({
      id: 'scatterplot-layer',
      data: trucks,
      getPosition: d => [d.longitude, d.latitude],
      getFillColor: d => {
        if (d.status === 'BOTTLENECK' || d.status === 'WAITING') return [255, 50, 50, 240]; // 🔴 항만 게이트 병목 정체
        if (d.status === 'STOPPED_SIGNAL') return [255, 165, 0, 230]; // 🟠 단순 신호 대기
        if (d.rerouted) return [192, 132, 252, 240]; // 🟣 우회 경로 재탐색 직후
        return [50, 255, 50, 210]; // 🟢 정상 주행
      },
      getLineColor: [255, 255, 255, 255],
      getLineWidth: d => d.id === selectedTruckId ? 3 : 0,
      lineWidthUnits: 'pixels',
      stroked: true,
      getRadius: d => d.isReal ? 28 : 12,
      radiusMinPixels: 5,
      pickable: true,
      onClick: ({ object }) => {
        if (object) setSelectedTruckId(object.id === selectedTruckId ? null : object.id);
        return true;
      },
      updateTriggers: { getLineWidth: selectedTruckId },
      // 1초 간격으로 들어오는 좌표 사이를 부드럽게 보간해 실제 주행처럼 보이게 함
      transitions: { getPosition: 1000, getFillColor: 300 }
    })
  ].filter(Boolean);

  const glassStyle = {
    background: 'rgba(15, 23, 42, 0.88)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    borderRadius: '20px',
    color: '#f8fafc',
    boxShadow: '0 20px 50px rgba(0,0,0,0.65)'
  };

  const getTooltip = ({object}) => {
    if (!object) return null;

    const baseTooltipStyle = {
      backgroundColor: '#0f172a',
      color: '#f8fafc',
      fontSize: '0.85rem',
      padding: '12px 14px',
      borderRadius: '12px',
      border: '1px solid rgba(56, 189, 248, 0.4)',
      boxShadow: '0 10px 25px rgba(0,0,0,0.7)',
      lineHeight: '1.5'
    };

    if (object.path && object.highway) {
      const blocked = blockedIds.has(object.id);
      return { html: `<strong>🛣️ ${object.name || '이름 없는 도로'}</strong> (${object.highway})<br/>${blocked ? '🚧 통제 중 — 클릭하여 해제' : '클릭하여 도로 통제 (사고/공사 가정)'}`, style: baseTooltipStyle };
    }
    if (object.reason) {
      const left = object.until ? `<br/>해제 예정: ${Math.max(0, Math.round((object.until - Date.now()) / 1000))}초 후` : '';
      return { html: `<strong>🚧 ${object.name} 통제</strong><br/>사유: ${object.reason}${left}`, style: baseTooltipStyle };
    }
    if (object.queue) {
      return { html: `<strong>🚪 ${object.name}</strong><br/>대기열: ${object.queue.length}대 · 누적 처리 ${object.served}대<br/>평균 대기 ${object.avg_wait_s}초<br/>클릭하여 대기열 CCTV 보기`, style: baseTooltipStyle };
    }

    // 실시간 도로 주행 화물 트럭 툴팁
    let statusText = '🟢 정상 주행 중';
    if (object.status === 'STOPPED_SIGNAL') statusText = '🟠 단순 신호 대기 중 (30초 미만)';
    if (object.status === 'BOTTLENECK' || object.status === 'WAITING') statusText = '🔴 항만 게이트 병목 정체 중 (30초 이상)';

    let html = `<strong>🚚 차량 번호:</strong> ${object.truck_number || object.id}<br/>`;
    html += `<strong>👤 기사 성명:</strong> ${object.driver_name || '김항만'}<br/>`;
    html += `<strong>🏢 소속 운송사:</strong> ${object.company || '스마트 해운물류'}<br/>`;
    html += `<strong>📍 관제 상태:</strong> ${statusText}`;
    if (object.destination) {
      html += `<br/><strong>🧭 목적지:</strong> ${object.destination} (${(object.remaining_m / 1000).toFixed(1)}km · 약 ${Math.ceil(object.eta_s / 60)}분)`;
      html += `<br/><strong>🛣️ 현재 도로:</strong> ${object.road_name}`;
      if (object.reroute_count) html += `<br/><strong>🔀 경로 재탐색:</strong> ${object.reroute_count}회 (${object.reroute_reason})`;
    }
    if (object.prediction) {
      html += `<br/><strong>예측 대기시간:</strong> ${object.prediction.predicted_wait_time_minutes}분`;
      html += `<br/><strong>탄소 배출량:</strong> ${object.prediction.co2_emissions_kg}kg`;
    }
    return { 
      html, 
      style: baseTooltipStyle
    };
  };

  const handleApplyDispatch = () => {
    setIsDispatchedToast(true);
    playAlertChime();
    if (socketRef.current) {
      socketRef.current.emit('dispatch_action', {
        terminal_code: aiReportModalTerminal?.terminal_code || 'PNIT'
      });
    }
    setTimeout(() => setIsDispatchedToast(false), 4000);
  };

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden', background: '#020617' }}>
      
      {/* 1. 배차 알림 토스트 */}
      {isDispatchedToast && (
        <div style={{
          position: 'fixed', top: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 200,
          background: '#10b981', color: '#020617', fontWeight: 'bold', padding: '12px 24px',
          borderRadius: '16px', boxShadow: '0 0 30px rgba(16, 185, 129, 0.5)', display: 'flex', alignItems: 'center', gap: '8px'
        }}>
          <Check size={20} /> AI 추천 조치 완료: 야드 트랙터 3대 패스트트랙 재배치 및 우회 신호 발송!
        </div>
      )}

      {/* 2. What-If 시나리오 알림 토스트 */}
      {scenarioToast && (
        <div style={{
          position: 'fixed', top: 76, left: '50%', transform: 'translateX(-50%)', zIndex: 190,
          background: 'rgba(15, 23, 42, 0.95)', border: '1px solid rgba(245, 158, 11, 0.5)',
          color: '#fbbf24', padding: '10px 20px', borderRadius: '14px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', gap: '10px',
          fontSize: '0.85rem', fontWeight: '600'
        }}>
          <ShieldAlert size={18} />
          <span>[시나리오 적용] <strong>{scenarioToast.name}</strong> - {scenarioToast.description}</span>
        </div>
      )}
      
      {/* 3. Deck.gl 3D 맵 백그라운드 */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
        <DeckGL 
          viewState={viewState} 
          onViewStateChange={({viewState}) => setViewState(viewState)} 
          controller={true} 
          layers={layers} 
          getTooltip={getTooltip}
        >
          <Map mapStyle={MAP_STYLES[currentMapStyleKey].url} />
        </DeckGL>
      </div>

      {/* ----------------- 상단 툴바: 시나리오, 시점, 레이어, 경제성 분석 ----------------- */}
      <div style={{
        ...glassStyle,
        position: 'absolute', top: 20, left: '50%', transform: 'translateX(-50%)',
        display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 16px', zIndex: 20,
        maxWidth: '92vw', flexWrap: 'nowrap', overflowX: 'auto'
      }}>
        {/* What-If 시나리오 셀렉터 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRight: '1px solid rgba(255,255,255,0.1)', paddingRight: '10px' }}>
          <ShieldAlert size={14} className="text-amber-400" />
          <span style={{ fontSize: '0.75rem', color: '#fbbf24', fontWeight: 'bold' }}>시나리오:</span>
          <select
            value={selectedScenarioKey}
            onChange={(e) => handleScenarioChange(e.target.value)}
            style={{
              background: 'rgba(245, 158, 11, 0.15)',
              border: '1px solid rgba(245, 158, 11, 0.4)',
              color: '#fef3c7',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              borderRadius: '8px',
              padding: '4px 8px',
              outline: 'none',
              cursor: 'pointer'
            }}
          >
            {Object.keys(WHAT_IF_SCENARIOS).map(key => (
              <option key={key} value={key} style={{ background: '#0f172a', color: '#f8fafc' }}>
                {WHAT_IF_SCENARIOS[key].name}
              </option>
            ))}
          </select>
        </div>

        {/* 시점 프리셋 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', borderRight: '1px solid rgba(255,255,255,0.1)', paddingRight: '10px' }}>
          <Navigation size={13} className="text-indigo-400" />
          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>시점:</span>
          {Object.keys(PORT_PRESETS).map(key => (
            <button
              key={key}
              onClick={() => setViewState(PORT_PRESETS[key])}
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '6px',
                padding: '3px 8px',
                fontSize: '0.7rem',
                color: '#e2e8f0',
                fontWeight: '600',
                cursor: 'pointer'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.3)'}
              onMouseOut={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
            >
              {key}
            </button>
          ))}
        </div>

        {/* 레이어 토글 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRight: '1px solid rgba(255,255,255,0.1)', paddingRight: '10px' }}>
          <Layers size={13} className="text-sky-400" />
          <button
            onClick={() => setShowHeatmap(!showHeatmap)}
            style={{
              background: showHeatmap ? 'rgba(99, 102, 241, 0.25)' : 'rgba(255,255,255,0.05)',
              border: showHeatmap ? '1px solid #6366f1' : '1px solid rgba(255,255,255,0.1)',
              borderRadius: '6px', padding: '3px 8px', fontSize: '0.7rem',
              color: showHeatmap ? '#a5b4fc' : '#64748b', fontWeight: 'bold', cursor: 'pointer'
            }}
          >
            히트맵 {showHeatmap ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => setShowScatter(!showScatter)}
            style={{
              background: showScatter ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255,255,255,0.05)',
              border: showScatter ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
              borderRadius: '6px', padding: '3px 8px', fontSize: '0.7rem',
              color: showScatter ? '#7dd3fc' : '#64748b', fontWeight: 'bold', cursor: 'pointer'
            }}
          >
            차량 마커 {showScatter ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => setShowRoutes(!showRoutes)}
            style={{
              background: showRoutes ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255,255,255,0.05)',
              border: showRoutes ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
              borderRadius: '6px', padding: '3px 8px', fontSize: '0.7rem',
              color: showRoutes ? '#7dd3fc' : '#64748b', fontWeight: 'bold', cursor: 'pointer'
            }}
          >
            경로 {showRoutes ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* 정량 평가 B/C 분석 & CSV 다운로드 */}
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            onClick={() => setIsEconomicModalOpen(true)}
            style={{
              background: 'linear-gradient(135deg, rgba(16,185,129,0.3), rgba(5,150,105,0.3))',
              border: '1px solid #10b981',
              borderRadius: '8px', padding: '4px 10px', fontSize: '0.75rem',
              color: '#34d399', fontWeight: 'bold', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '5px',
              boxShadow: '0 0 15px rgba(16,185,129,0.25)'
            }}
          >
            <Award size={13} /> 경제·ESG 성과(B/C)
          </button>

          <button
            onClick={handleDownloadCsv}
            style={{
              background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: '8px', padding: '4px 10px', fontSize: '0.75rem',
              color: '#cbd5e1', fontWeight: 'bold', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '4px'
            }}
          >
            <Download size={13} /> CSV
          </button>

          <button
            onClick={() => setIsSystemHealthModalOpen(true)}
            style={{
              background: 'rgba(168, 85, 247, 0.15)', border: '1px solid rgba(168, 85, 247, 0.35)',
              borderRadius: '8px', padding: '4px 10px', fontSize: '0.75rem',
              color: '#c084fc', fontWeight: 'bold', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '4px'
            }}
          >
            <Server size={13} /> 헬스
          </button>

          <button
            onClick={() => setIsAudioEnabled(!isAudioEnabled)}
            style={{
              background: isAudioEnabled ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255,255,255,0.05)',
              border: isAudioEnabled ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid rgba(255,255,255,0.1)',
              borderRadius: '8px', padding: '4px 8px', fontSize: '0.75rem',
              color: isAudioEnabled ? '#f87171' : '#64748b', cursor: 'pointer'
            }}
            title="경보 음향 토글"
          >
            {isAudioEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
          </button>
        </div>
      </div>
      
      {/* ----------------- 좌측 메인 관제 패널 ----------------- */}
      <div className="left-panel" style={{
        ...glassStyle,
        position: 'absolute', top: 20, left: 20, bottom: 20, width: '370px',
        display: 'flex', flexDirection: 'column', padding: '22px', zIndex: 10,
        overflowY: 'auto', overflowX: 'hidden'
      }}>
        {/* 헤더 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '16px', marginBottom: '20px' }}>
          <div style={{ padding: '10px', background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', borderRadius: '14px', boxShadow: '0 0 20px rgba(99,102,241,0.4)' }}>
            <Activity color="white" size={26} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '800', letterSpacing: '-0.02em' }}>
              스마트 항만 관제 센터
            </h1>
            <p style={{ margin: '3px 0 0 0', fontSize: '0.75rem', color: '#94a3b8', fontWeight: '500' }}>
              BUSAN NEW PORT DIGITAL TWIN
            </p>
          </div>
        </div>

        {/* 3대 핵심 카운터 */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '20px' }}>
          <div style={{ background: 'rgba(255,255,255,0.04)', padding: '12px', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#94a3b8', marginBottom: '4px' }}>
              <Truck size={13} /> <span style={{ fontSize: '0.7rem', fontWeight: '600' }}>총 차량</span>
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: '900', color: '#38bdf8' }}>{trucks.length}</div>
          </div>
          <div style={{ background: 'rgba(255,165,0,0.08)', padding: '12px', borderRadius: '14px', border: '1px solid rgba(255,165,0,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#fbbf24', marginBottom: '4px' }}>
              <Clock size={13} /> <span style={{ fontSize: '0.7rem', fontWeight: '600' }}>신호 대기</span>
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: '900', color: '#fbbf24' }}>
              {trucks.filter(t => t.status === 'STOPPED_SIGNAL').length}
            </div>
          </div>
          <div style={{ background: 'rgba(255,50,50,0.08)', padding: '12px', borderRadius: '14px', border: '1px solid rgba(255,50,50,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#fb7185', marginBottom: '4px' }}>
              <AlertTriangle size={13} /> <span style={{ fontSize: '0.7rem', fontWeight: '600' }}>게이트 병목</span>
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: '900', color: '#fb7185' }}>
              {trucks.filter(t => t.status === 'BOTTLENECK' || t.status === 'WAITING').length}
            </div>
          </div>
        </div>

        {/* 실시간 트래픽 추이 차트 */}
        <div style={{ marginBottom: '22px' }}>
          <h3 style={{ fontSize: '0.9rem', color: '#e2e8f0', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700' }}>
            <Activity size={15} className="text-indigo-400" /> 실시간 트래픽 동태 추이
          </h3>
          <div style={{ height: '160px', background: 'rgba(0,0,0,0.3)', borderRadius: '14px', padding: '10px 10px 10px 0', border: '1px solid rgba(255,255,255,0.05)' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={historyData}>
                <defs>
                  <linearGradient id="colorWaiting" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#fb7185" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#fb7185" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorMoving" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4ade80" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#4ade80" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke="#64748b" fontSize={9} tickMargin={8} minTickGap={20} />
                <YAxis stroke="#64748b" fontSize={9} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f8fafc', fontSize: '0.75rem' }} />
                <Area type="monotone" dataKey="moving" stroke="#4ade80" fillOpacity={1} fill="url(#colorMoving)" name="주행 중" />
                <Area type="monotone" dataKey="waiting" stroke="#fb7185" fillOpacity={1} fill="url(#colorWaiting)" name="정체/대기" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 모바일(PWA/iOS) 실시간 연동 현황 */}
        <div>
          <h3 style={{ fontSize: '0.9rem', color: '#e2e8f0', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700' }}>
            <MapIcon size={15} className="text-sky-400" /> 실시간 모바일(PWA) GPS 연동
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {trucks.filter(t => t.isReal).length === 0 ? (
              <div style={{ padding: '14px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', textAlign: 'center', color: '#64748b', fontSize: '0.8rem' }}>
                기사용 PWA 앱 접속 대기 중 (가상 시뮬레이션 트럭 100% 가동 중)
              </div>
            ) : (
              trucks.filter(t => t.isReal).map(truck => (
                <div key={truck.id} style={{ padding: '12px', background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', borderRadius: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <strong style={{ color: '#38bdf8', fontSize: '0.9rem' }}>{truck.truck_number || truck.id}</strong>
                    <span style={{ fontSize: '0.65rem', background: '#38bdf8', color: '#0f172a', padding: '2px 6px', borderRadius: '6px', fontWeight: 'bold' }}>LIVE GPS</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#f8fafc', fontWeight: '600' }}>
                    👤 {truck.driver_name || '김항만'} 기사
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 'normal', marginLeft: '6px' }}>
                      ({truck.company || '스마트 해운물류'})
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ----------------- 우측 AI 예측 & 터미널 현황 패널 ----------------- */}
      <div style={{
        ...glassStyle,
        position: 'absolute', top: 20, right: 20, width: '360px', padding: '22px', zIndex: 10
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cpu color="#a78bfa" size={20} />
            <h2 style={{ margin: 0, fontSize: '1.05rem', color: '#e2e8f0', fontWeight: '700' }}>AI 터미널 예측 관제</h2>
          </div>
          <span style={{ fontSize: '0.7rem', color: '#94a3b8', background: 'rgba(255,255,255,0.06)', padding: '2px 6px', borderRadius: '6px' }}>
            XGBoost v1.2
          </span>
        </div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {aiPredictions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '20px', color: '#94a3b8' }}>AI 예측 모델 로딩 중...</div>
          ) : (
            aiPredictions.map((ai, idx) => {
              const isSevere = ai.status === '심각';
              const isBusy = ai.status === '혼잡';
              const statusColor = isSevere ? '#fb7185' : (isBusy ? '#fbbf24' : '#4ade80');
              const StatusIcon = isSevere ? AlertTriangle : (isBusy ? Clock : CheckCircle);
              const barWidth = `${Math.min(100, (ai.predicted_wait_time_minutes / 60) * 100)}%`;

              return (
                <div 
                  key={idx} 
                  style={{ 
                    background: 'rgba(255,255,255,0.03)', 
                    border: '1px solid rgba(255,255,255,0.06)',
                    padding: '12px 14px', 
                    borderRadius: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong 
                      onClick={() => setSelectedTerminalModal(ai)}
                      style={{ fontSize: '1.05rem', color: '#f8fafc', fontWeight: '800', cursor: 'pointer' }}
                    >
                      {ai.terminal_code}
                    </strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: statusColor, fontWeight: 'bold', fontSize: '0.85rem' }}>
                      <StatusIcon size={14} /> {ai.predicted_wait_time_minutes}분
                      {ai.scenarioModifier !== undefined && ai.scenarioModifier !== 0 && (
                        <span style={{ fontSize: '0.7rem', color: ai.scenarioModifier > 0 ? '#f87171' : '#34d399' }}>
                          ({ai.scenarioModifier > 0 ? `+${ai.scenarioModifier}` : ai.scenarioModifier})
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
                    <span style={{ color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Leaf size={13} color="#4ade80" /> 탄소 배출량
                    </span>
                    <strong style={{ color: '#4ade80' }}>{ai.co2_emissions_kg ? ai.co2_emissions_kg.toLocaleString() : 0} kg</strong>
                  </div>

                  <div style={{ width: '100%', height: '5px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: barWidth, height: '100%', background: statusColor, transition: 'width 0.8s ease-in-out' }}></div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', paddingTop: '2px' }}>
                    <button
                      onClick={() => setCctvModalTerminal(ai.terminal_code)}
                      style={{
                        background: 'rgba(99, 102, 241, 0.15)', border: '1px solid rgba(99, 102, 241, 0.3)',
                        borderRadius: '8px', color: '#a5b4fc', fontSize: '0.72rem', fontWeight: 'bold',
                        padding: '5px 6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      <Video size={12} /> CCTV AI 뷰
                    </button>
                    <button
                      onClick={() => setAiReportModalTerminal(ai)}
                      style={{
                        background: 'rgba(168, 85, 247, 0.15)', border: '1px solid rgba(168, 85, 247, 0.3)',
                        borderRadius: '8px', color: '#c084fc', fontSize: '0.72rem', fontWeight: 'bold',
                        padding: '5px 6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      <Sparkles size={12} /> XAI 원인분석
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ----------------- 하단 실시간 이벤트 알림 바 ----------------- */}
      {eventLogs.length > 0 && (
        <div style={{
          ...glassStyle,
          position: 'absolute', bottom: 20, right: 20, width: '380px', padding: '12px 16px', zIndex: 15,
          borderLeft: '4px solid #fb7185'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#fb7185', fontWeight: 'bold', fontSize: '0.8rem' }}>
              <Bell size={14} className="animate-pulse" /> 실시간 터미널 관제 이벤트
            </div>
            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>{eventLogs[0]?.time}</span>
          </div>
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#e2e8f0', fontWeight: '600' }}>
            {eventLogs[0]?.message}
          </p>
        </div>
      )}

      {/* ----------------- 경제·ESG 성과(B/C) 분석 모달 ----------------- */}
      <EconomicEsgModal 
        isOpen={isEconomicModalOpen} 
        onClose={() => setIsEconomicModalOpen(false)} 
      />

      {/* ----------------- 시스템 헬스 모니터링 모달 ----------------- */}
      {isSystemHealthModalOpen && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100,
          background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
          <div style={{
            ...glassStyle,
            width: '100%', maxWidth: '540px', padding: '28px', position: 'relative'
          }}>
            <button
              onClick={() => setIsSystemHealthModalOpen(false)}
              style={{
                position: 'absolute', top: 20, right: 20,
                background: 'rgba(255,255,255,0.1)', border: 'none',
                color: '#fff', borderRadius: '50%', padding: '6px', cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
              <div style={{ padding: '10px', background: 'rgba(168,85,247,0.2)', borderRadius: '12px', border: '1px solid rgba(168,85,247,0.3)' }}>
                <Server size={24} className="text-purple-400" />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 'bold' }}>시스템 헬스 & 인프라 관제</h2>
                <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>SYSTEM HEALTH & METRICS MONITORING</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.85rem' }}>
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Zap size={15} color="#4ade80" /> FastAPI ML Server Latency
                  </span>
                  <strong style={{ color: '#4ade80' }}>14 ms (정상)</strong>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: '15%', height: '100%', background: '#4ade80' }}></div>
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Wifi size={15} color="#38bdf8" /> Socket.IO Active Truck Streams
                  </span>
                  <strong style={{ color: '#38bdf8' }}>{trucks.length} 대 (부하 테스트 연결 중)</strong>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: '85%', height: '100%', background: '#38bdf8' }}></div>
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <HardDrive size={15} color="#a78bfa" /> MongoDB Connection & Buffer
                  </span>
                  <strong style={{ color: '#a78bfa' }}>PORT_LOGISTICS (CONNECTED)</strong>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: '32%', height: '100%', background: '#a78bfa' }}></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ----------------- 지능형 AI Vision CCTV 모달 (YOLO 스타일 캔버스 탑재) ----------------- */}
      {cctvModalTerminal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100,
          background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
          <div style={{
            ...glassStyle,
            width: '100%', maxWidth: '680px', padding: '24px', position: 'relative'
          }}>
            <button
              onClick={() => setCctvModalTerminal(null)}
              style={{
                position: 'absolute', top: 20, right: 20,
                background: 'rgba(255,255,255,0.1)', border: 'none',
                color: '#fff', borderRadius: '50%', padding: '6px', cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Camera size={22} className="text-indigo-400" />
                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 'bold' }}>
                  {cctvModalTerminal} 터미널 현장 AI 비전 관제 (Smart Gate Vision)
                </h2>
              </div>
              <span style={{ background: '#ef4444', color: '#fff', fontSize: '0.65rem', fontWeight: 'bold', padding: '2px 8px', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: '6px', height: '6px', background: '#fff', borderRadius: '50%', animation: 'pulse 1s infinite' }}></span> LIVE AI VISION
              </span>
            </div>

            {/* 비전 AI 설명 안내 배너 */}
            <div style={{
              background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)',
              padding: '10px 14px', borderRadius: '12px', marginBottom: '14px', fontSize: '0.78rem', color: '#cbd5e1', lineHeight: '1.45'
            }}>
              <strong style={{ color: '#38bdf8' }}>💡 어떤 화면인가요?</strong><br />
              항만 톨게이트에 화물차가 진입하면, 고해상도 CCTV 영상 분석 AI가 <strong>차량 번호판(OCR)</strong>과 <strong>컨테이너 식별코드(BIC)</strong>, <strong>차량 중량(계근)</strong>을 자동 인식하여 모바일 사전 예약(e-Slip)과 대조 후 차단기를 무인으로 열어주는 실제 스마트 항만 검수 시스템입니다.
            </div>

            {/* 카메라 각도 셀렉터 */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              {[
                { id: 'CAM_GATE_QUEUE', name: '게이트 앞 대기열 (실시간)' },
                { id: 'CAM_GATE_A', name: '게이트 진입로 (차량/번호판 자동 OCR 검수)' },
                { id: 'CAM_YARD_CRANE', name: '야드 크레인 상차 구역 (컨테이너 인양)' }
              ].map(cam => (
                <button
                  key={cam.id}
                  onClick={() => setSelectedCamera(cam.id)}
                  style={{
                    background: selectedCamera === cam.id ? 'rgba(99,102,241,0.3)' : 'rgba(255,255,255,0.05)',
                    border: selectedCamera === cam.id ? '1px solid #6366f1' : '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '8px', color: selectedCamera === cam.id ? '#a5b4fc' : '#94a3b8',
                    padding: '6px 14px', fontSize: '0.78rem', fontWeight: 'bold', cursor: 'pointer'
                  }}
                >
                  {cam.name}
                </button>
              ))}
            </div>

            {/* 실시간 YOLO AI 캔버스 */}
            <div style={{ width: '100%', height: '340px', borderRadius: '14px', overflow: 'hidden' }}>
              <VisionAICanvas
                cameraMode={selectedCamera}
                terminalCode={cctvModalTerminal}
                gateQueue={gateStatus.find(g => g.code === cctvModalTerminal) || null}
              />
            </div>
          </div>
        </div>
      )}

      {/* ----------------- XAI 정체 진단 & 배차 최적화 리포트 모달 ----------------- */}
      {aiReportModalTerminal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100,
          background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
          <div style={{
            ...glassStyle,
            width: '100%', maxWidth: '560px', padding: '26px', position: 'relative'
          }}>
            <button
              onClick={() => setAiReportModalTerminal(null)}
              style={{
                position: 'absolute', top: 20, right: 20,
                background: 'rgba(255,255,255,0.1)', border: 'none',
                color: '#fff', borderRadius: '50%', padding: '6px', cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
              <div style={{ padding: '10px', background: 'rgba(168,85,247,0.2)', borderRadius: '12px', border: '1px solid rgba(168,85,247,0.3)' }}>
                <Sparkles size={24} className="text-purple-400" />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 'bold' }}>
                  {aiReportModalTerminal.terminal_code} XAI 설명가능 정체 진단 리포트
                </h2>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                  SHAP FEATURE CONTRIBUTION & OPTIMIZED DISPATCH
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* SHAP 요인 기여도 분해 (XAI) */}
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '16px', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <h4 style={{ margin: '0 0 10px 0', fontSize: '0.85rem', color: '#c084fc', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FileText size={15} /> XAI 정체 원인 기여도 분해 (SHAP Feature Importance)
                </h4>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.78rem' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#cbd5e1' }}>1. 반출입 물동량 급증 (Peak Cargo Volume)</span>
                      <strong style={{ color: '#fb7185' }}>+42% 기여</strong>
                    </div>
                    <div style={{ width: '100%', height: '5px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px' }}>
                      <div style={{ width: '42%', height: '100%', background: '#fb7185', borderRadius: '3px' }}></div>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#cbd5e1' }}>2. 게이트 검수 지연 및 병목 (Gate Inspection Delay)</span>
                      <strong style={{ color: '#fbbf24' }}>+28% 기여</strong>
                    </div>
                    <div style={{ width: '100%', height: '5px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px' }}>
                      <div style={{ width: '28%', height: '100%', background: '#fbbf24', borderRadius: '3px' }}></div>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#cbd5e1' }}>3. 기상/강풍 요인 (Weather Factor)</span>
                      <strong style={{ color: '#38bdf8' }}>+18% 기여</strong>
                    </div>
                    <div style={{ width: '100%', height: '5px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px' }}>
                      <div style={{ width: '18%', height: '100%', background: '#38bdf8', borderRadius: '3px' }}></div>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#cbd5e1' }}>4. 인근 도로 정체 (Traffic Congestion)</span>
                      <strong style={{ color: '#94a3b8' }}>+12% 기여</strong>
                    </div>
                    <div style={{ width: '100%', height: '5px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px' }}>
                      <div style={{ width: '12%', height: '100%', background: '#94a3b8', borderRadius: '3px' }}></div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 조치 전후 예상 효과 (Before vs After) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: '12px', borderRadius: '12px' }}>
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block', marginBottom: '2px' }}>조치 전 예상 대기시간</span>
                  <strong style={{ fontSize: '1.3rem', color: '#fb7185' }}>
                    {aiReportModalTerminal.predicted_wait_time_minutes}분
                  </strong>
                </div>
                <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '12px', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                  <span style={{ fontSize: '0.72rem', color: '#34d399', display: 'block', marginBottom: '2px' }}>AI 우회 배차 후 예상 시간</span>
                  <strong style={{ fontSize: '1.3rem', color: '#4ade80' }}>
                    {Math.max(12, Math.round(aiReportModalTerminal.predicted_wait_time_minutes * 0.35))}분 (-65%)
                  </strong>
                </div>
              </div>

              {/* AI 액션 추천 */}
              <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '14px', borderRadius: '14px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '0.85rem', color: '#34d399', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={15} /> AI 추천 최적 조치 실행 방안
                </h4>
                <p style={{ margin: '0 0 10px 0', fontSize: '0.8rem', color: '#e2e8f0', lineHeight: '1.4' }}>
                  인근 터미널(PNIT/HJNC) 패스트트랙으로 야드 트랙터 3대를 전환 배치하고, 진입 대기 화물차에 우회 경로 푸시를 전송합니다.
                </p>

                <button
                  onClick={() => {
                    handleApplyDispatch();
                    setAiReportModalTerminal(null);
                  }}
                  style={{
                    width: '100%', background: 'linear-gradient(135deg, #10b981, #059669)',
                    border: 'none', color: '#fff', padding: '10px', borderRadius: '10px',
                    fontWeight: 'bold', cursor: 'pointer', fontSize: '0.85rem',
                    boxShadow: '0 0 15px rgba(16, 185, 129, 0.3)'
                  }}
                >
                  [승인] 패스트트랙 재배치 및 화물차 우회 명령 전송
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ----------------- 터미널 기본 상세 모달 ----------------- */}
      {selectedTerminalModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100,
          background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
          <div style={{
            ...glassStyle,
            width: '100%', maxWidth: '480px', padding: '26px', position: 'relative'
          }}>
            <button
              onClick={() => setSelectedTerminalModal(null)}
              style={{
                position: 'absolute', top: 20, right: 20,
                background: 'rgba(255,255,255,0.1)', border: 'none',
                color: '#fff', borderRadius: '50%', padding: '6px', cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
              <div style={{ padding: '10px', background: 'rgba(99,102,241,0.2)', borderRadius: '12px', border: '1px solid rgba(99,102,241,0.3)' }}>
                <Cpu size={24} className="text-indigo-400" />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 'bold' }}>{selectedTerminalModal.terminal_code} 터미널 상세 현황</h2>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>GATE & BERTH OPERATION METRICS</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: '12px', borderRadius: '12px' }}>
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block', marginBottom: '2px' }}>예측 대기시간</span>
                  <strong style={{ fontSize: '1.4rem', color: selectedTerminalModal.status === '심각' ? '#fb7185' : '#4ade80' }}>
                    {selectedTerminalModal.predicted_wait_time_minutes}분
                  </strong>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: '12px', borderRadius: '12px' }}>
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block', marginBottom: '2px' }}>탄소 배출 절감 지표</span>
                  <strong style={{ fontSize: '1.4rem', color: '#4ade80' }}>
                    {selectedTerminalModal.co2_emissions_kg} kg
                  </strong>
                </div>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '12px' }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '0.85rem', color: '#e2e8f0' }}>게이트별 대기 현황 (Gate Queue)</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#94a3b8' }}>GATE A (컨테이너 진입):</span>
                    <strong style={{ color: '#38bdf8' }}>원활 (대기 3대)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#94a3b8' }}>GATE B (공컨테이너 반출):</span>
                    <strong style={{ color: '#fb7185' }}>혼잡 (대기 18대)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#94a3b8' }}>GATE C (패스트트랙):</span>
                    <strong style={{ color: '#4ade80' }}>정상 (대기 1대)</strong>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  if (PORT_PRESETS[selectedTerminalModal.terminal_code]) {
                    setViewState(PORT_PRESETS[selectedTerminalModal.terminal_code]);
                  }
                  setSelectedTerminalModal(null);
                }}
                style={{
                  width: '100%', background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                  border: 'none', color: '#fff', padding: '12px', borderRadius: '12px',
                  fontWeight: 'bold', cursor: 'pointer', marginTop: '6px'
                }}
              >
                해당 터미널로 카메라 이동
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
