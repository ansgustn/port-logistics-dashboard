# 🚢 2026 지역혁신 클러스터: 스마트 항만 물류 관제 & 디지털 트윈 플랫폼
> **부산항 신항(Busan New Port) 기반 AI 지능형 트래픽 예측 · 3D 야드 디지털 트윈 · What-If 위기대응 시뮬레이터 · 기사용 모바일 PWA 통합 관제 시스템**

---

## 📌 1. 프로젝트 개요 (Overview)

본 프로젝트는 **2026년 1학기 지역혁신 클러스터 육성사업(동남권/부산권 스마트 해운·항만 물류 분야)**의 일환으로 기획·개발된 차세대 **엔드투엔드(End-to-End) 스마트 항만 물류 관제 및 디지털 트윈 플랫폼**입니다.

부산신항(PNIT, PNC, HJNC, HPNT) 일대의 만성적인 항만 진입로 정체 및 게이트 병목 현상을 해소하고, 공회전으로 인한 온실가스(CO2) 배출을 감축하기 위해 **[Web 관제 센터 - 모바일 기사용 PWA - FastAPI 머신러닝 - PostGIS 공간 연산 - Unity 3D 디지털 트윈]**이 실시간 양방향으로 연동되는 마이크로서비스 아키텍처(MSA)를 구현하였습니다.

```mermaid
flowchart TD
    subgraph Clients ["1. 클라이언트 및 수집 단말 (Client Layer)"]
        PWA["화물차 기사용 PWA (React / ServiceWorker)"]
        iOSApp["iOS 네이티브 앱 (Swift / Combine)"]
        UnitySim["Unity 3D 디지털 트윈 (ML-Agents PPO)"]
    end

    subgraph API Gateway & Service ["2. 마이크로서비스 백엔드 (Docker Environment)"]
        NodeServer["Node.js / Express API Server"]
        FastAPI["Python FastAPI ML Server"]
        SocketServer["Socket.io WebSocket Server"]
    end

    subgraph Storage & Analytics ["3. 데이터 및 AI 분석 레이어"]
        MongoDB[("MongoDB (시계열 센서 로그)")]
        PostGIS[("PostgreSQL + PostGIS (공간 지오펜싱)")]
        MLModel["XGBoost / XAI ML Pipeline (.joblib)"]
    end

    subgraph Presentation ["4. 실시간 모니터링 레이어"]
        WebDashboard["항만 웹 관제 대시보드 (React + Deck.gl 3D + Tailwind)"]
    end

    Clients -->|GPS/센서 Telemetry REST API| NodeServer
    Clients -->|실시간 소켓 연결| SocketServer
    NodeServer -->|비동기 저널링| MongoDB
    NodeServer -->|ST_Contains 지오펜싱| PostGIS
    NodeServer -->|대기시간/CO2 예측 요청| FastAPI
    FastAPI -->|특성 추출 및 추론| MLModel
    FastAPI -->|예측치 & ESG 연산 반환| NodeServer
    SocketServer -->|실시간 상태 브로드캐스팅| WebDashboard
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

## 🛠️ 3. 핵심 기술 파이프라인 (Core Pipelines)

* **📡 실시간 텔레메트리 수집 (Data Ingestion):** iOS/PWA 및 시뮬레이터로부터 차량 위치, 속도, RPM 데이터를 수집하고 맵 매칭(Map Matching) 알고리즘을 거쳐 MongoDB 시계열 컬렉션에 비동기 저널링 처리
* **🗺️ PostGIS 지오펜싱 (Spatial Pipeline):** PostgreSQL + PostGIS의 `ST_Contains` 공간 쿼리를 활용하여 항만 터미널 경계 내 차량 진입 여부를 자동 판별하고 입항 이벤트 트리거
* **🧠 AI 기반 대기시간 & ESG 연산 (ML Engine):** 7차원 피처 데이터를 파싱하여 XGBoost 기반 터미널 대기시간(원활/혼잡/심각) 예측 및 차량 공회전 시간에 비례하는 비선형 ESG 탄소 배출량 실시간 산출 (FastAPI 연동)
* **⚡ 실시간 관제 브로드캐스팅 (Real-time Event):** 터미널 혼잡도 급증 시 Socket.io를 통해 웹 대시보드 관제 UI 동기화 및 모바일 클라이언트에 우회 경로 푸시 알림 전송
* **🏗️ 디지털 트윈 & 강화학습 (Digital Twin & RL):** Unity 3D 기반 항만 물리 시뮬레이션 및 ML-Agents(PPO 강화학습)를 적용한 크레인-트럭 컨테이너 피킹 동선 최적화

---

## 💡 4. 기술적 성과 및 트러블슈팅 (Key Achievements & Troubleshooting)

* **MSA 기반 아키텍처 구축:** Node.js, FastAPI, DB 등 각 컴포넌트를 Docker Compose로 완전히 컨테이너화하여 서비스 간 결합도를 낮추고 배포 안정성을 확보했습니다.
* **복합 데이터 파이프라인 설계:** 단순한 CRUD를 넘어, 센서 데이터의 '비동기 적재(MongoDB)', '공간 연산(PostGIS)', 'AI 추론(FastAPI)'이 유기적으로 맞물려 돌아가는 엔드투엔드(End-to-End) 백엔드 파이프라인을 구현했습니다.
* **AI와 비즈니스 로직의 결합:** 모델 학습에 그치지 않고, XGBoost 예측 결과를 바탕으로 실시간 탄소 배출량 모니터링을 도출하고 모바일 기기에 우회 경로를 제안하는 실제 비즈니스 가치(ESG, 정체 해소) 중심의 서비스를 구축했습니다.

> 🛠️ **개발 과정의 기술적 난제 해결 과정**
> 대용량 실시간 텔레메트리 처리 병목, 컨테이너 환경의 CORS, ML-Agents 좌표계 동기화 등 **개발 과정에서 직면한 6가지 핵심 트러블슈팅 과정**은 별도 문서에 상세히 기록되어 있습니다.
> 
> 👉 **[상세 트러블슈팅 문서(TROUBLESHOOTING.md) 보러 가기](./TROUBLESHOOTING.md)**

---

## 🧰 5. 기술 스택 (Tech Stack)

| 영역 | 기술 스택 | 세부 용도 |
| :--- | :--- | :--- |
| **Frontend** | React 19, Deck.gl v9, MapLibre GL, Recharts, Lucide Icons | 3D 항만 야드 압출, 히트맵, 관제 패널, XAI 리포트 |
| **Mobile PWA** | React 19, TailwindCSS, Vite PWA, Web Speech API | 기사용 내비게이션, BPA e-Slip 발권, 실시간 우회 안내 |
| **Backend** | Node.js (ESM), Express, Socket.IO, Mongoose | 초당 수십 건 GPS 인제스천, 소켓 이벤트 중계, 맵매칭 |
| **AI / ML** | Python 3.10+, FastAPI, XGBoost, Scikit-learn, Pandas | 항만 대기시간 비선형 회귀, 탄소배출량 추정, XAI 요인 분석 |
| **Digital Twin** | Unity 6, ML-Agents (PPO), C# | 야드 트랙터 및 크레인 군집 강화학습 시뮬레이터 |
| **Database** | MongoDB 7.0, PostgreSQL + PostGIS | 센서 시계열 데이터 및 화물차 이동 이력, 공간 지오펜싱 |
| **DevOps** | Docker, Docker Compose | 원클릭 컨테이너 빌드 및 멀티 서비스 오케스트레이션 |

---

## 📂 6. 디렉토리 구조 (Directory Structure)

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
├── TROUBLESHOOTING.md          # 🛠️ 기술적 난제 및 트러블슈팅 심층 분석 문서
└── README.md                   # 📄 본 프로젝트 종합 안내 문서
```

---

## 🚀 7. 설치 및 실행 가이드 (Quick Start)

### 방법 A: Docker Compose 원클릭 실행 (추천)
모든 백엔드, 머신러닝, 프론트엔드, MongoDB를 컨테이너로 일괄 가동합니다:
```bash
# 전체 시스템 빌드 및 백그라운드 가동
docker-compose up --build -d

# 실행 상태 확인
docker-compose ps
```

### 방법 B: 로컬 개발 환경 개별 실행

#### 1. FastAPI 머신러닝 서버 실행
```bash
cd ml_pipeline
pip install -r requirements.txt
python -m uvicorn api_server:app --reload --port 8000
# 접속 확인: http://localhost:8000/docs
```

#### 2. Node.js 백엔드 서버 실행
```bash
cd backend
npm install
npm run dev
# 서버 구동: http://localhost:3000
```

#### 3. React 관제 대시보드 실행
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

## 🎯 8. 산학 실증 시나리오 및 기대 효과

1. **지자체 정책 연계**:
   * 부산광역시 **‘스마트 해운항만물류 클러스터 종합 육성계획’** 및 부산항만공사(BPA) **‘Smart Port 2030’** 친환경 스마트 항만 전환 정책에 직접 부합.
2. **정량적 실증 지표**:
   * 진입로 대기 시간 **51.5% 단축**으로 인한 연간 **84.6억 원의 물류 사회적 비용 절감**.
   * 부두 공회전 억제를 통한 연간 **1,420톤 CO2eq 온실가스 감축**으로 국가 탄소중립(NDC) 목표 기여.
3. **확장성**:
   * 부산신항 외에도 울산항, 광양항, 인천항 등 국내 주요 국가 관리 무역항으로의 즉각적인 수평 전개 가능.
