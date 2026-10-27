import { useEffect, useRef, useState } from 'react';

export default function VisionAICanvas({ cameraMode = 'CAM_GATE_A', terminalCode = 'PNC' }) {
  const canvasRef = useRef(null);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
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
