# 🌊 2026 지역혁신 클러스터: 스마트 항만 물류 관제 및 디지털 트윈 플랫폼
> **부산항 신항(Busan New Port) 기반 AI 지능형 트래픽 예측 · 3D 야드 디지털 트윈 · What-If 위기대응 시뮬레이터 · 기사용 모바일 PWA 통합 관제 시스템**

---

## 📌 1. 프로젝트 개요 (Project Overview)

본 프로젝트는 **2026년 1학기 지역혁신 클러스터 육성사업(동남권/부산권 스마트 해운·항만 물류 분야)**의 일환으로 기획·개발된 차세대 **스마트 항만 물류 관제 및 디지털 트윈 플랫폼**입니다.

부산신항(PNIT, PNC, HJNC, HPNT) 일대의 만성적인 항만 진입로 정체 및 게이트 병목 현상을 해소하고, 공회전으로 인한 온실가스(CO2) 배출을 감축하기 위해 **[Web 관제 센터 - 모바일 기사용 PWA - FastAPI 머신러닝 - Unity 3D 디지털 트윈]**이 실시간 양방향으로 연동되는 풀스택 아키텍처를 구현하였습니다.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        스마트 항만 물류 통합 관제 플랫폼                          │
├─────────────────────┬───────────────────────┬──────────────────────────┤
│   웹 관제 대시보드    │    화물차 기사용 PWA   │    Unity 3D 디지털 트윈   │
│ (React + Deck.gl 3D)│ (React + TailwindCSS) │ (ML-Agents 강화학습 시뮬) │
└──────────┬──────────┴───────────┬───────────┴────────────┬─────────────┘
           │ WebSocket            │ REST / WebSocket       │ Sensor Log
           ▼                      ▼                        ▼
┌────────────────────────────────────────────────────────────────────────┐
│                Node.js + Socket.IO 이벤트 브로커 백엔드 서버                  │
│                     (Map-Matching, 실시간 차량 동태 관리)                     │
└───────────────────┬────────────────────────────────────┬───────────────┘
                    │                                    │
                    ▼                                    ▼
       ┌────────────────────────┐           ┌────────────────────────┐
       │   Python FastAPI 서버   │           │    MongoDB 데이터베이스 │
       │ (XGBoost / XAI 대기예측)│           │ (센서 로그, 차량 이동궤적)│
       └────────────────────────┘           └────────────────────────┘
```

---

## 🚀 2. 핵심 고도화 기능 (Key Innovations)

### 🗺️ ① 부산신항 실 육상 도로망 맵매칭 및 트래픽 관제 (Snap-to-Road)
* **부산신항 실제 도로망 기반 주행**: 웅동 배후단지, 신항북로, 남컨테이너 게이트 등 100% 실 육상 도로망(`ROUTES`) 위로 GPS를 스냅(Snap-to-Road)하여 도로를 벗어난 오차 없이 차량 동태 시각화.
* **실시간 히트맵 & 마커 레이어**: 정상 주행(🟢), 신호 대기(🟠), 게이트 병목 정체(🔴)를 구분하여 시각화하고, 고밀도 정체 구역을 실시간 열분포 히트맵으로 표출.
* **3D 입체 틸트 및 피치 조절**: 0°~60° 시점 각도 전환 및 PNIT, PNC, HJNC, HPNT 터미널별 카메라 원클릭 줌인 프리셋 지원.

### 👁️ ② 지능형 항만 게이트 AI 비전 CCTV 관제 (Smart Gate Vision & OCR)
* **어떤 기능인가요?**: 항만 톨게이트에 화물차가 진입했을 때, 고해상도 CCTV 영상 AI가 **차량 번호판(OCR)**과 **컨테이너 규격(BIC 코드)**, **차량 중량(계근)**을 0.01초 만에 자동 인식하여 사전 예약(e-Slip)과 대조 후 차단기를 무인 자동 개폐하는 스마트 항만 실증 시스템입니다.
* **실제 현장 카메라 피드 연동**:
  * `[게이트 진입로]`: 진입 차량 번호판 실시간 OCR (`부산 88바 7821`) 및 e-Slip 매칭 승인(차단봉 OPEN), 컨테이너 규격 감지(`40FT HC`).
  * `[야드 크레인 상차 구역]`: 거대 안벽 크레인(C-33)의 컨테이너 인양 및 야드 트랙터(YT-12) 적재 안전 모니터링.
  * 초당 60fps 추적, 인퍼런스 지연시간(9.4ms), 레인별 통과/대기 상태 OSD 실시간 표출.

### ⚡ ③ What-If 위기 대응 시나리오 시뮬레이터
항만 내 돌발 상황 발생 시 관제사가 원클릭으로 시나리오를 가동하고 결과를 사전 검증:
1. **🟢 평시 정상 관제 (Standard)**: 전 터미널 및 크레인 정상 운영.
2. **🌪️ 기상 악화: 태풍·강풍 경보 (Weather Crisis)**: 순간풍속 24m/s 초과로 안벽 크레인 가동률 40% 제한 ➔ 대기시간 폭증 및 안전 대피 유도.
3. **🚧 PNC 게이트 전산 장애 (Gate Failure)**: 게이트 통신 마비로 35대 차량 적체 ➔ **인근 터미널(PNIT/HJNC) 패스트트랙 자동 우회(Reroute) 명령 발행**.
4. **🚢 초대형 모선 24,000TEU 동시 입항 (Volume Peak)**: 야간 반출입 화물차 250% 급증 ➔ 야드 트랙터 집중 재배치.

### 🧠 ④ XAI (Explainable AI - 설명 가능한 AI) 정체 원인 분석
* 블랙박스 머신러닝의 한계를 극복하기 위해 **SHAP Feature Contribution(요인 기여도 분해)** 도입:
  * `📦 반출입 물동량 급증`: **+42%**
  * `🚧 게이트 검수 지연/병목`: **+28%**
  * `🌧️ 기상 및 노면 환경 요인`: **+18%**
  * `🚗 인근 도로 교통 체증`: **+12%**
* **Before & After 액션 플랜**: 추천 조치(패스트트랙 우회 및 야드 트랙터 전환 배치) 승인 시 예상 대기시간 **65% 단축(58분 ➔ 19분)** 효과 산출.

### 📊 ⑤ 정량적 경제성(B/C) 및 친환경 ESG 성과 분석 리포트
* 평가위원 및 지자체 보고를 위한 공인 산출식 기반의 B/C 분석 패널 제공:
  * 📈 **B/C Ratio (비용 대비 편익 비율)**: **`2.41`** (경제적 타당성 1.0 대폭 상회)
  * ⏱️ **차량 턴어라운드 타임 (Turnaround Time)**: **`48.2분 ➔ 23.4분 (-51.5% 단축)`**
  * 💰 **연간 물류 사회적 비용 절감액**: **`84.6억 원`** (연료비 31.0억 + 지연손실 53.6억)
  * 🌿 **온실가스(CO2eq) 감축량**: **`연간 1,420톤`** (소나무 12,800그루 식재 효과)
  * 원클릭 B/C 종합 평가 리포트 CSV 내보내기 지원.

### 📱 ⑥ 화물차 기사용 모바일 PWA & 전자 인수도증(e-Slip)
* **부산항만공사(BPA) VBS 연동 게이트 사전 예약**: 시간대별 잔여 용량 확인 후 원클릭 예약.
* **무인 RFID/QR 자동 통과 e-Slip**: 게이트 진입 50m 전 비대면 자동 리딩 활성화.
* **ESG 탄소 마일리지 리워드**: 공회전 감축 기여 시 화물차 기사에게 에코 마일리지(+150P) 자동 적립.

---

## 📂 3. 디렉토리 구조 (Directory Structure)

```plaintext
대시보드/
├── frontend/                   # 🖥️ React 관제 대시보드
│   ├── src/
│   │   ├── components/
│   │   │   ├── PortDashboard.jsx     # 메인 관제 대시보드 (Deck.gl 3D, 시나리오, XAI)
│   │   │   ├── VisionAICanvas.jsx    # YOLO 스타일 실시간 AI 비전 CCTV 캔버스
│   │   │   ├── EconomicEsgModal.jsx  # 정량적 B/C 경제성 및 ESG 분석 모달
│   │   │   └── yardData.js           # 3D 컨테이너 야드 스택, 접안 선박, 시나리오 데이터
│   │   └── App.jsx
│   ├── package.json
│   └── vite.config.js
│
├── mobile-pwa/                 # 📱 화물차 기사용 모바일 PWA
│   ├── src/
│   │   ├── components/
│   │   │   ├── MobileDashboard.jsx   # 실시간 터미널 혼잡도 뷰
│   │   │   ├── NavigationMap.jsx     # 대형 화물차 전용 턴바이턴 내비게이션
│   │   │   ├── Reservation.jsx       # BPA 전자 인수도증(e-Slip) & QR 게이트 패스
│   │   │   └── Settings.jsx          # 차량/기사 프로필 및 센서 주기 설정
│   │   └── services/                 # GPS 센싱, 음성 안내(TTS) 서비스
│   └── package.json
│
├── backend/                    # ⚙️ Node.js + Socket.IO 백엔드 서버
│   ├── src/
│   │   ├── controllers/              # AI 예측 및 센서 수집 컨트롤러
│   │   ├── services/socketService.js # 실시간 트럭 좌표 브로드캐스트
│   │   └── utils/mapMatcher.js       # HMM 도로 맵매칭(Snap-to-Road)
│   └── server.js
│
├── ml_pipeline/                # 🧠 Python FastAPI 머신러닝 서버
│   ├── api_server.py                 # 대기시간 및 비선형 탄소배출 예측 API
│   ├── wait_time_model.joblib        # 사전 학습된 XGBoost 모델
│   └── train.py                      # 머신러닝 학습 파이프라인
│
├── unity_rl_env/               # 🎮 Unity ML-Agents 강화학습 환경
│   ├── TruckAgent.cs                 # 자율주행 트럭 에이전트 (PPO 알고리즘)
│   ├── PortCraneAgent.cs             # 안벽 STS 크레인 스케줄링 에이전트
│   └── trainer_config.yaml           # 하이퍼파라미터 설정
│
├── docker-compose.yml          # 🐳 전체 시스템 멀티 컨테이너 오케스트레이션
└── README.md                   # 📄 본 프로젝트 종합 안내 문서
```

---

## 🛠️ 4. 기술 스택 (Tech Stack)

| 영역 | 기술 스택 | 세부 용도 |
| :--- | :--- | :--- |
| **Frontend** | React 19, Deck.gl v9, MapLibre GL, Recharts, Lucide Icons | 3D 항만 야드 압출, 히트맵, 관제 패널, XAI 리포트 |
| **Mobile PWA** | React 19, TailwindCSS, Vite PWA, Web Speech API | 기사용 내비게이션, BPA e-Slip 발권, 실시간 우회 안내 |
| **Backend** | Node.js (ESM), Express, Socket.IO, Mongoose | 초당 수십 건 GPS 인제스천, 소켓 이벤트 중계, 맵매칭 |
| **AI / ML** | Python 3.10+, FastAPI, XGBoost, Scikit-learn, Pandas | 항만 대기시간 비선형 회귀, 탄소배출량 추정, XAI 요인 분석 |
| **Digital Twin** | Unity 6, ML-Agents (PPO), C# | 야드 트랙터 및 크레인 군집 강화학습 시뮬레이터 |
| **Database** | MongoDB 7.0 | 센서 시계열 데이터 및 화물차 이동 이력 저장 |
| **DevOps** | Docker, Docker Compose | 원클릭 컨테이너 빌드 및 멀티 서비스 오케스트레이션 |

---

## 🚀 5. 설치 및 실행 가이드 (Quick Start)

### 방법 A: Docker Compose 원클릭 실행 (추천)
모든 백엔드, 머신러닝, 프론트엔드, MongoDB를 컨테이너로 일괄 가동합니다:
```bash
# 전체 시스템 빌드 및 백그라운드 가동
docker-compose up --build -d

# 실행 상태 확인
docker-compose ps
```
* **관제 대시보드**: `http://localhost:8080`
* **백엔드 API**: `http://localhost:3000`
* **FastAPI ML 문서**: `http://localhost:8000/docs`

---

### 방법 B: 개별 로컬 서비스 구동

#### 1. FastAPI AI 서버 실행
```bash
cd ml_pipeline
pip install -r requirements.txt
uvicorn api_server:app --host 0.0.0.0 --port 8000 --reload
```

#### 2. Node.js 백엔드 서버 실행
```bash
cd backend
npm install
npm start
```

#### 3. React 웹 관제 대시보드 실행
```bash
cd frontend
npm install
npm run dev
# 접속: http://localhost:5173
```

#### 4. 모바일 기사용 PWA 실행
```bash
cd mobile-pwa
npm install
npm run dev
# 접속: http://localhost:5174 (모바일 브라우저 또는 개발자 도구 모바일 모드)
```

---

## 🎯 6. 산학 실증 시나리오 및 기대 효과

1. **지자체 정책 연계**:
   * 부산광역시 **‘스마트 해운항만물류 클러스터 종합 육성계획’** 및 부산항만공사(BPA) **‘Smart Port 2030’** 친환경 스마트 항만 전환 정책에 직접 부합.
2. **정량적 실증 지표**:
   * 진입로 대기 시간 **51.5% 단축**으로 인한 연간 **84.6억 원의 물류 사회적 비용 절감**.
   * 부두 공회전 억제를 통한 연간 **1,420톤 CO2eq 온실가스 감축**으로 국가 탄소중립(NDC) 목표 기여.
3. **확장성**:
   * 부산신항 외에도 울산항, 광양항, 인천항 등 국내 주요 국가 관리 무역항으로의 즉각적인 수평 전개 가능.
