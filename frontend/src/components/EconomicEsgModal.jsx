import { X, TrendingDown, DollarSign, Clock, Leaf, ShieldCheck, Download, Award, FileSpreadsheet } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';

export default function EconomicEsgModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  const monthlySavingsData = [
    { month: '1월', beforeWait: 52, afterWait: 26, savedCost: 6.8, co2Saved: 112 },
    { month: '2월', beforeWait: 49, afterWait: 24, savedCost: 7.1, co2Saved: 118 },
    { month: '3월', beforeWait: 55, afterWait: 25, savedCost: 7.9, co2Saved: 125 },
    { month: '4월', beforeWait: 47, afterWait: 22, savedCost: 6.9, co2Saved: 115 },
    { month: '5월', beforeWait: 45, afterWait: 21, savedCost: 7.3, co2Saved: 120 },
    { month: '6월', beforeWait: 58, afterWait: 27, savedCost: 8.5, co2Saved: 138 },
  ];

  const glassStyle = {
    background: 'rgba(15, 23, 42, 0.94)',
    backdropFilter: 'blur(24px)',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    borderRadius: '24px',
    color: '#f8fafc',
    boxShadow: '0 25px 60px rgba(0,0,0,0.85)'
  };

  const handleExportSummary = () => {
    const csv = `\uFEFF지표명,도입 전(기존),스마트 관제 도입 후,개선율 및 경제적 효과\n` +
      `평균 차량 턴어라운드(분),48.2분,23.4분,-51.5% 단축\n` +
      `연간 물류비용 절감액(원),-,84.6억 원 절감,연료비 31.0억 + 지연손실 53.6억\n` +
      `연간 온실가스(CO2) 감축량,-,1420 톤 CO2eq,소나무 12800그루 식재 효과\n` +
      `비용 대비 편익 비율(B/C Ratio),-,2.41,경제적 타당성(1.0 초과) 확보\n` +
      `항만 게이트 병목 발생 빈도,일 평균 7.2회,일 평균 1.4회,-80.5% 급감\n`;
    
    const encoded = encodeURI(`data:text/csv;charset=utf-8,${csv}`);
    const link = document.createElement('a');
    link.href = encoded;
    link.download = `smart_port_economic_bc_report_${Date.now()}.csv`;
    link.click();
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 120,
      background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(12px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px'
    }}>
      <div style={{
        ...glassStyle,
        width: '100%', maxWidth: '860px', maxHeight: '90vh', overflowY: 'auto',
        padding: '32px', position: 'relative'
      }}>
        {/* 닫기 버튼 */}
        <button
          onClick={onClose}
          style={{
            position: 'absolute', top: 24, right: 24,
            background: 'rgba(255,255,255,0.1)', border: 'none',
            color: '#fff', borderRadius: '50%', padding: '8px', cursor: 'pointer',
            transition: 'background 0.2s'
          }}
          onMouseOver={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.4)'}
          onMouseOut={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
        >
          <X size={20} />
        </button>

        {/* 상단 타이틀 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '24px' }}>
          <div style={{ padding: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', borderRadius: '16px', boxShadow: '0 0 25px rgba(16,185,129,0.4)' }}>
            <Award size={28} color="#fff" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '800' }}>
                지역혁신 클러스터 실증: 정량적 경제·ESG 성과(B/C) 분석
              </h2>
              <span style={{ fontSize: '0.75rem', background: 'rgba(16,185,129,0.2)', color: '#34d399', border: '1px solid rgba(16,185,129,0.4)', padding: '2px 8px', borderRadius: '8px', fontWeight: 'bold' }}>
                B/C 2.41
              </span>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
              부산항 신항 4대 터미널 실시간 AI 배차 및 디지털 트윈 관제 도입에 따른 종합 성과
            </p>
          </div>
        </div>

        {/* 4대 핵심 정량 지표 카드 */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '14px', marginBottom: '28px' }}>
          <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '16px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#34d399', fontSize: '0.75rem', fontWeight: '700', marginBottom: '6px' }}>
              <DollarSign size={15} /> 연간 물류비 절감액
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#34d399' }}>84.6억 원</div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '4px' }}>연료비 31억 + 지연손실 53.6억</div>
          </div>

          <div style={{ background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', padding: '16px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#38bdf8', fontSize: '0.75rem', fontWeight: '700', marginBottom: '6px' }}>
              <Clock size={15} /> 턴어라운드 시간
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#38bdf8' }}>-51.5%</div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '4px' }}>48.2분 ➔ 23.4분 단축</div>
          </div>

          <div style={{ background: 'rgba(168, 85, 247, 0.08)', border: '1px solid rgba(168, 85, 247, 0.25)', padding: '16px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#c084fc', fontSize: '0.75rem', fontWeight: '700', marginBottom: '6px' }}>
              <Leaf size={15} /> 연간 온실가스(CO2) 감축
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#c084fc' }}>1,420 톤</div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '4px' }}>소나무 12,800그루 효과</div>
          </div>

          <div style={{ background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', padding: '16px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#fbbf24', fontSize: '0.75rem', fontWeight: '700', marginBottom: '6px' }}>
              <TrendingDown size={15} /> 게이트 병목 발생빈도
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#fbbf24' }}>-80.5%</div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '4px' }}>일 7.2회 ➔ 1.4회 급감</div>
          </div>
        </div>

        {/* 월별 성과 추이 차트 */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '18px', padding: '20px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h4 style={{ margin: 0, fontSize: '0.95rem', color: '#f8fafc', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={18} className="text-emerald-400" /> 월별 대기시간 단축 및 누적 물류비 절감액 추이
            </h4>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>단위: 대기시간(분), 절감액(억 원)</span>
          </div>

          <div style={{ height: '220px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySavingsData}>
                <defs>
                  <linearGradient id="colorBefore" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.7}/>
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorAfter" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.7}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#f8fafc', fontSize: '0.8rem' }} />
                <Legend wrapperStyle={{ fontSize: '0.75rem' }} />
                <Area type="monotone" dataKey="beforeWait" stroke="#f43f5e" fillOpacity={1} fill="url(#colorBefore)" name="도입 전 대기시간 (분)" />
                <Area type="monotone" dataKey="afterWait" stroke="#10b981" fillOpacity={1} fill="url(#colorAfter)" name="AI 도입 후 대기시간 (분)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 지자체 및 산학 실증 시나리오 부합성 표 */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '18px', padding: '20px', marginBottom: '24px' }}>
          <h4 style={{ margin: '0 0 12px 0', fontSize: '0.95rem', color: '#f8fafc', fontWeight: '700' }}>
            🏢 부산시 스마트 해운·항만 물류 정책 및 실증 부합성
          </h4>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '0.8rem', color: '#cbd5e1' }}>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '12px', borderRadius: '12px', borderLeft: '3px solid #38bdf8' }}>
              <strong style={{ color: '#38bdf8', display: 'block', marginBottom: '4px' }}>부산항만공사(BPA) VBS 연계성</strong>
              차량예약시스템(Vehicle Booking System)과 연동하여 터미널 내 피크 시간대(14:00~17:00) 진입 차량을 사전 분산 예약 처리.
            </div>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '12px', borderRadius: '12px', borderLeft: '3px solid #10b981' }}>
              <strong style={{ color: '#10b981', display: 'block', marginBottom: '4px' }}>친환경 스마트 항만(Green Port 2030)</strong>
              항만 인근 화물차 공회전(Idling) 최소화로 미세먼지 및 질소산화물(NOx) 배출 38% 감축 효과 달성.
            </div>
          </div>
        </div>

        {/* 액션 버튼 */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button
            onClick={handleExportSummary}
            style={{
              background: 'linear-gradient(135deg, #10b981, #059669)',
              border: 'none', color: '#fff', padding: '12px 20px', borderRadius: '12px',
              fontWeight: 'bold', fontSize: '0.85rem', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '8px',
              boxShadow: '0 0 20px rgba(16,185,129,0.3)'
            }}
          >
            <FileSpreadsheet size={16} /> B/C 정량 평가 리포트 CSV 내보내기
          </button>
        </div>
      </div>
    </div>
  );
}
