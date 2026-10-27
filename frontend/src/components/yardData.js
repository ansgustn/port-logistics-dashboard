// What-If 위기 대응 시뮬레이터 시나리오 데이터

export const WHAT_IF_SCENARIOS = {
  NORMAL: {
    id: 'NORMAL',
    name: '🟢 평시 정상 관제',
    tag: 'STANDARD',
    description: '모든 터미널 게이트 및 야드 크레인이 정상 운영 중입니다.',
    pncModifier: 0,
    pnitModifier: 0,
    hjncModifier: 0,
    hpntModifier: 0,
    trafficMultiplier: 1.0,
    co2Multiplier: 1.0,
    alertLevel: 'LOW'
  },
  TYPHOON: {
    id: 'TYPHOON',
    name: '🌪️ 기상 악화: 태풍·강풍 경보',
    tag: 'WEATHER CRISIS',
    description: '순간최대풍속 24m/s 초과로 야드 안벽 크레인 가동률이 40%로 제한되어 대기시간이 폭증합니다.',
    pncModifier: 45,
    pnitModifier: 35,
    hjncModifier: 30,
    hpntModifier: 50,
    trafficMultiplier: 1.8,
    co2Multiplier: 2.4,
    alertLevel: 'CRITICAL',
    actionPlan: '항만 방파제 대피 및 크레인 결속 조치, 진입 화물차 외곽 임시 화물주차장 대기 유도'
  },
  PNC_FAILURE: {
    id: 'PNC_FAILURE',
    name: '🚧 PNC 게이트 전산 장애 (긴급)',
    tag: 'GATE BOTTLENECK',
    description: 'PNC 게이트 B/C 무인인식시스템 통신 마비로 35대 차량이 진입로에 정체되었습니다.',
    pncModifier: 55,
    pnitModifier: -10, // 타 터미널로 우회 분산
    hjncModifier: -5,
    hpntModifier: 5,
    trafficMultiplier: 2.1,
    co2Multiplier: 2.8,
    alertLevel: 'EMERGENCY',
    actionPlan: 'PNC 진입 예정 화물차 28대에 대해 PNIT/HJNC 패스트트랙 자동 우회(Reroute) 명령 즉시 발송'
  },
  MEGA_VESSEL: {
    id: 'MEGA_VESSEL',
    name: '🚢 초대형 모선 24,000TEU 입항 피크',
    tag: 'VOLUME PEAK',
    description: '초대형 컨테이너선 동시 하역으로 야간 반출입 트럭이 250% 급증했습니다.',
    pncModifier: 28,
    pnitModifier: 22,
    hjncModifier: 18,
    hpntModifier: 38,
    trafficMultiplier: 2.5,
    co2Multiplier: 2.2,
    alertLevel: 'HIGH',
    actionPlan: '야드 트랙터 8대 긴급 추가 투입 및 터미널 간 내부 도로(ITV) 전용 레인 개방'
  }
};
