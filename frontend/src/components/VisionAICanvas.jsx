import { useEffect, useRef, useState } from 'react';

export default function VisionAICanvas({ cameraMode = 'CAM_GATE_A', terminalCode = 'PNC', gateQueue = null }) {
  const canvasRef = useRef(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  // 1초마다 바뀌는 대기열 데이터는 ref로 넘겨 렌더 루프를 재시작하지 않음
  const gateQueueRef = useRef(gateQueue);
  useEffect(() => { gateQueueRef.current = gateQueue; }, [gateQueue]);

  useEffect(() => {
    if (cameraMode === 'CAM_GATE_QUEUE') {
      return startQueueCamera(canvasRef.current, terminalCode, gateQueueRef);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;

    // 카메라 모드에 따른 실제 현장 CCTV 이미지 로드
    const bgImage = new Image();
    bgImage.src = cameraMode === 'CAM_YARD_CRANE' ? '/assets/cctv/crane.jpg' : '/assets/cctv/gate.jpg';
    bgImage.onload = () => {
      setImageLoaded(true);
    };

    let frame = 0;

    const render = () => {
      frame++;
      const width = canvas.width;
      const height = canvas.height;

      // 1. 실제 항만 CCTV 영상 프레임 그리기
      if (bgImage.complete && bgImage.naturalWidth > 0) {
        ctx.drawImage(bgImage, 0, 0, width, height);
      } else {
        ctx.fillStyle = '#0a0f1d';
        ctx.fillRect(0, 0, width, height);
      }

      // CCTV 특유의 미세한 스캔라인 및 비네팅 필터
      ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
      ctx.fillRect(0, 0, width, height);

      // 2. 카메라 모드별 실제 AI 객체 인식(YOLO + 번호판 OCR) 박스 오버레이
      if (cameraMode === 'CAM_GATE_A' || cameraMode === 'CAM_DRONE_TOP') {
        // [객체 1] 2번 게이트 통과 중인 빨간색 화물 트럭
        const b1X = width * 0.40;
        const b1Y = height * 0.44;
        const b1W = width * 0.18;
        const b1H = height * 0.38;

        // 초록색 AI 바운딩 박스
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        drawBracketBox(ctx, b1X, b1Y, b1W, b1H, 12);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
        ctx.fillRect(b1X, b1Y, b1W, b1H);

        // 상단 라벨
        drawTag(ctx, b1X, b1Y - 20, '#10b981', '#020617', 'TRUCK [99.2%] · 부산 88바 7821');

        // 번호판(OCR) 정밀 인식 타겟팅 (하단 번호판 부근)
        const platePulse = Math.sin(frame * 0.1) * 2;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(b1X + b1W * 0.35 - platePulse, b1Y + b1H * 0.85 - platePulse, 40 + platePulse * 2, 16 + platePulse * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.fillRect(b1X + b1W * 0.35, b1Y + b1H * 0.85, 40, 16);

        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 9px monospace';
        ctx.fillText('OCR: MATCHED (e-Slip 승인 🟢)', b1X, b1Y + b1H + 14);

        // [객체 2] 1번 게이트 HMM 40FT 컨테이너
        const b2X = width * 0.12;
        const b2Y = height * 0.45;
        const b2W = width * 0.24;
        const b2H = height * 0.32;

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        drawBracketBox(ctx, b2X, b2Y, b2W, b2H, 10);
        drawTag(ctx, b2X, b2Y - 18, '#38bdf8', '#020617', 'CNTR: 40FT HC [HMMU 920412]');

        // [객체 3] 3번 게이트 대기 중인 노란색 트럭
        const b3X = width * 0.77;
        const b3Y = height * 0.48;
        const b3W = width * 0.14;
        const b3H = height * 0.28;

        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        drawBracketBox(ctx, b3X, b3Y, b3W, b3H, 10);
        drawTag(ctx, b3X, b3Y - 18, '#f59e0b', '#020617', 'WEIGHING [계근 중: 34.2T]');

        // 게이트 레인 신호등 상태 OSD
        drawLaneStatus(ctx, 16, height - 38, [
          { lane: '1번 레인 (BPA)', status: '통과 승인 🟢', color: '#10b981' },
          { lane: '2번 레인 (FASTPASS)', status: 'OCR 검수 완료 🟢', color: '#10b981' },
          { lane: '3번 레인 (계근대)', status: '측정 중 (34.2T) 🟡', color: '#fbbf24' },
          { lane: '4번 레인 (비상)', status: '대기 (WAIT) 🔴', color: '#f43f5e' }
        ]);

      } else {
        // [야드 크레인 모드 (CAM_YARD_CRANE)]
        const crX = width * 0.50;
        const crY = height * 0.42;
        const crW = width * 0.18;
        const crH = height * 0.26;

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        drawBracketBox(ctx, crX, crY, crW, crH, 12);
        drawTag(ctx, crX, crY - 18, '#38bdf8', '#020617', 'CONTAINER SPREADER LIFTING (40FT)');

        const trX = width * 0.46;
        const trY = height * 0.72;
        const trW = width * 0.16;
        const trH = height * 0.20;

        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        drawBracketBox(ctx, trX, trY, trW, trH, 12);
        drawTag(ctx, trX, trY - 18, '#10b981', '#020617', 'YARD TRACTOR #YT-12 (상차 정렬)');

        drawLaneStatus(ctx, 16, height - 38, [
          { lane: '크레인 C-33', status: '컨테이너 인양 중 (28.4T) 🟢', color: '#10b981' },
          { lane: '야드 트랙터 YT-12', status: '상차 구역 대기 중 🟢', color: '#10b981' },
          { lane: '안전 구역', status: '작업자 접근 없음 (SECURE) 🟢', color: '#10b981' }
        ]);
      }

      // 3. 상단 CCTV 전문 OSD 정보 오버레이
      ctx.fillStyle = '#0ea5e9';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(`CCTV CAM-04 // BUSAN NEW PORT [${terminalCode}] // ${cameraMode}`, 16, 22);

      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 10px monospace';
      const fps = (59.6 + Math.sin(frame * 0.05) * 0.4).toFixed(1);
      ctx.fillText(`FPS: ${fps} | LATENCY: 9.4ms | YOLOv11 + OCR ENGINE`, width - 310, 22);

      // 녹화(REC) 인디케이터
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(width - 24, 18, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10px monospace';
      ctx.fillText('REC', width - 52, 22);

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [cameraMode, terminalCode]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', borderRadius: '12px', background: '#020617' }}>
      <canvas
        ref={canvasRef}
        width={640}
        height={340}
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
      {/* CCTV 비네팅 및 렌즈 테두리 */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        boxShadow: 'inset 0 0 30px rgba(0, 0, 0, 0.7)',
        border: '1px solid rgba(56, 189, 248, 0.3)'
      }}></div>
    </div>
  );
}

// ---------------------------------------------------------------
// 게이트 진입 대기열 CCTV (CAM_GATE_QUEUE)
//  - 서버 gate_status 의 실제 대기열(순번·차량번호·대기시간)을 원근 투영으로 렌더링
//  - 카메라는 대기열 후미에서 게이트 방향을 바라보는 시점 (선두 차량이 가장 멀리)
//  - 대기열이 줄면 각 차량이 앞으로 부드럽게 전진
// ---------------------------------------------------------------
function startQueueCamera(canvas, terminalCode, gateQueueRef) {
  if (!canvas) return undefined;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const HORIZON = H * 0.3, F = 90, CAM_H = 1.4, SPACING = 1.25;
  const shown = new Map(); // truckId -> 화면상 대기 순번(보간값)
  let frame = 0, rafId;

  const project = (x, z) => ({ x: W / 2 + (x * F) / z, y: HORIZON + (CAM_H * F) / z, s: F / z });

  const render = () => {
    frame++;
    const gate = gateQueueRef.current;
    const queue = gate?.queue || [];
    const gateZ = Math.max(queue.length, 5) * SPACING + 2.5;

    // 배경: 하늘/야드 + 도로
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, '#0b1220');
    sky.addColorStop(1, '#1e293b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, HORIZON);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, HORIZON, W, H - HORIZON);

    const roadL = project(-3.2, 0.9), roadR = project(3.2, 0.9);
    const farL = project(-3.2, gateZ + 6), farR = project(3.2, gateZ + 6);
    ctx.fillStyle = '#273244';
    ctx.beginPath();
    ctx.moveTo(roadL.x, H); ctx.lineTo(farL.x, farL.y); ctx.lineTo(farR.x, farR.y); ctx.lineTo(roadR.x, H);
    ctx.closePath();
    ctx.fill();

    // 차선 점선 (흐르지 않음: 정차 중인 대기열)
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 2;
    for (let z = 1.2; z < gateZ + 4; z += 1.4) {
      const a = project(0, z), b = project(0, z + 0.6);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // 게이트 부스 + 차단기
    const g = project(0, gateZ);
    ctx.fillStyle = '#334155';
    ctx.fillRect(g.x + 2.4 * g.s, g.y - 3.2 * g.s, 1.2 * g.s, 3.2 * g.s);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(g.x - 3.4 * g.s, g.y - 3.6 * g.s, 6.8 * g.s, 0.4 * g.s);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `bold ${Math.max(8, 0.35 * g.s)}px monospace`;
    ctx.fillText(`${terminalCode} GATE`, g.x - 1.2 * g.s, g.y - 3.25 * g.s);
    const barrierOpen = gate && queue.length && frame % 240 < 30;
    ctx.strokeStyle = barrierOpen ? '#10b981' : '#ef4444';
    ctx.lineWidth = Math.max(2, 0.12 * g.s);
    ctx.beginPath();
    ctx.moveTo(g.x + 2.4 * g.s, g.y - 1.2 * g.s);
    if (barrierOpen) ctx.lineTo(g.x + 2.0 * g.s, g.y - 3.0 * g.s);
    else ctx.lineTo(g.x - 2.6 * g.s, g.y - 1.2 * g.s);
    ctx.stroke();

    // 대기 차량 (먼 쪽=선두부터 그려야 가까운 차가 위에 겹침)
    const ids = new Set(queue.map(q => q.id));
    for (const id of [...shown.keys()]) if (!ids.has(id)) shown.delete(id);
    queue.forEach((q, i) => {
      const cur = shown.has(q.id) ? shown.get(q.id) : i + 2;
      shown.set(q.id, cur + (i - cur) * 0.05);
    });

    queue.slice().reverse().forEach(q => {
      const k = shown.get(q.id);
      const z = gateZ - 1.4 - k * SPACING;
      if (z < 1.15) return; // 카메라 뒤쪽(화면 밖) 차량
      const p = project(-0.3, z);
      const tw = 2.3 * p.s, th = 3.0 * p.s;
      const x = p.x - tw / 2, y = p.y - th;
      // 컨테이너 + 트레일러 후면
      ctx.fillStyle = ['#b91c1c', '#1d4ed8', '#047857', '#a16207'][q.id.charCodeAt(q.id.length - 1) % 4];
      ctx.fillRect(x, y, tw, th * 0.82);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let r = 1; r < 6; r++) ctx.fillRect(x + (tw * r) / 6, y, Math.max(1, tw * 0.015), th * 0.82);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x, y + th * 0.82, tw, th * 0.18);
      // 번호판 + 후미등
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(p.x - tw * 0.16, y + th * 0.86, tw * 0.32, th * 0.08);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x + tw * 0.04, y + th * 0.86, tw * 0.08, th * 0.06);
      ctx.fillRect(x + tw * 0.88, y + th * 0.86, tw * 0.08, th * 0.06);

      // AI 바운딩 박스 + 라벨
      const color = q.wait_s >= 30 ? '#f43f5e' : '#f59e0b';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      drawBracketBox(ctx, x - 3, y - 3, tw + 6, th + 6, Math.max(6, tw * 0.12));
      if (p.s > 16) drawTag(ctx, x - 3, y - 21, color, '#020617', `#${q.position} ${q.truck_number || q.id} · ${q.wait_s}s`);
    });

    if (!gate) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('게이트 대기열 데이터 수신 대기 중...', W / 2 - 130, H / 2);
    } else if (!queue.length) {
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('대기 차량 없음 — 게이트 원활', W / 2 - 110, H * 0.62);
    }

    // OSD
    ctx.fillStyle = '#0ea5e9';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`CCTV CAM-Q1 // BUSAN NEW PORT [${terminalCode}] // GATE QUEUE`, 16, 22);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(W - 24, 18, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('REC', W - 52, 22);

    const longest = queue.reduce((m, q) => Math.max(m, q.wait_s), 0);
    drawLaneStatus(ctx, 16, H - 38, [
      { lane: '대기 차량', status: `${queue.length}대`, color: queue.length >= 5 ? '#f43f5e' : '#10b981' },
      { lane: '최장 대기', status: `${longest}초`, color: longest >= 30 ? '#f43f5e' : '#fbbf24' },
      { lane: '평균 대기', status: `${gate?.avg_wait_s ?? 0}초`, color: '#38bdf8' },
      { lane: '누적 처리', status: `${gate?.served ?? 0}대`, color: '#10b981' }
    ]);

    rafId = requestAnimationFrame(render);
  };
  render();
  return () => cancelAnimationFrame(rafId);
}

// 모서리 브래킷 스타일 바운딩 박스 함수
function drawBracketBox(ctx, x, y, w, h, len) {
  ctx.beginPath();
  // 좌상단
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  // 우상단
  ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
  // 우하단
  ctx.moveTo(x + w, y + h - len); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - len, y + h);
  // 좌하단
  ctx.moveTo(x + len, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - len);
  ctx.stroke();
}

// 태그 라벨 함수
function drawTag(ctx, x, y, bgColor, textColor, text) {
  ctx.font = 'bold 10px monospace';
  const metrics = ctx.measureText(text);
  ctx.fillStyle = bgColor;
  ctx.fillRect(x, y, metrics.width + 10, 16);
  ctx.fillStyle = textColor;
  ctx.fillText(text, x + 5, y + 12);
}

// 하단 레인별 실시간 감지 상태 바
function drawLaneStatus(ctx, x, y, lanes) {
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(x, y - 6, 608, 28);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.strokeRect(x, y - 6, 608, 28);

  let curX = x + 10;
  lanes.forEach(item => {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px monospace';
    ctx.fillText(`${item.lane}: `, curX, y + 12);
    const labelW = ctx.measureText(`${item.lane}: `).width;

    ctx.fillStyle = item.color;
    ctx.font = 'bold 9px monospace';
    ctx.fillText(item.status, curX + labelW, y + 12);
    const statusW = ctx.measureText(item.status).width;

    curX += labelW + statusW + 16;
  });
}
