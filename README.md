# 🚢 스마트 항만 물류 관제 & 디지털 트윈 플랫폼

> 부산신항 진입로 정체와 화물차 공회전 문제를 다루는 통합 관제 시스템입니다.
>
> 웹 관제 대시보드 · 화물차 기사용 PWA · FastAPI 머신러닝 서버 · PostGIS 공간 연산 · Unity 3D 디지털 트윈을 하나의 Docker Compose 환경으로 묶었습니다.

> 🏫 2026년 1학기 지역혁신 클러스터 육성사업(동남권 스마트 해운·항만 물류) 프로젝트

<!-- 대시보드 스크린샷 / 시연 GIF를 여기에: ![dashboard](docs/dashboard.png) -->

> ℹ️ **데이터 안내**: 이 프로젝트는 **시뮬레이션 기반 프로토타입**입니다. 차량 위치·대기시간 학습 데이터는 `ml_pipeline/data_generator.py`로 생성한 가상 데이터이며, CCTV·번호판 화면과 경제성(B/C)·탄소 감축 수치는 가정값으로 계산한 **데모용 추정치**입니다. 실제 항만 운영 데이터로 검증한 결과가 아닙니다.

---

## 📌 한눈에 보기

| 항목 | 내용 |
|---|---|
| 문제 | 부산신항(PNIT · PNC · HJNC · HPNT) 게이트 병목 → 화물차 대기·공회전 → 물류비·탄소 배출 증가 |
| 해결 | 차량 위치 수집 → 터미널 대기시간 예측 → 관제 화면 실시간 반영 → 기사에게 우회 경로 안내 |
| 구성 | React 관제 대시보드, 기사용 PWA, iOS 앱, Node.js API, FastAPI ML 서버, MongoDB, PostGIS, Unity ML-Agents |
| 팀 | 3명 (김성욱, 문현수, 김정명) |
| 담당 (문현수) | **웹 관제 대시보드 · 화물차 기사용 모바일 PWA 화면 구현** |

---

## 🏗 아키텍처

```mermaid
flowchart TD
    subgraph Clients ["클라이언트"]
        PWA["기사용 PWA (React)"]
        iOSApp["iOS 앱 (Swift)"]
        UnitySim["Unity 디지털 트윈 (ML-Agents PPO)"]
    end
    subgraph Backend ["백엔드 (Docker Compose)"]
        NodeServer["Node.js / Express API"]
        FastAPI["FastAPI ML 서버"]
        SocketServer["Socket.IO"]
    end
    subgraph Data ["데이터 · AI"]
        MongoDB[("MongoDB 시계열 로그")]
        PostGIS[("PostgreSQL + PostGIS")]
        MLModel["XGBoost 대기시간 모델"]
    end
    WebDashboard["웹 관제 대시보드 (React + Deck.gl)"]

    Clients -->|GPS · 센서 REST| NodeServer
    Clients -->|실시간 소켓| SocketServer
    NodeServer -->|비동기 적재| MongoDB
    NodeServer -->|ST_Contains 지오펜싱| PostGIS
    NodeServer -->|대기시간 · CO2 예측 요청| FastAPI
    FastAPI --> MLModel
    SocketServer -->|상태 브로드캐스트| WebDashboard
```

---

## ✨ 주요 기능

### ① 실제 도로망 기반 차량 관제 (Snap-to-Road)
- GPS 좌표를 부산신항 주변 실제 도로망(웅동 배후단지, 신항북로, 남컨테이너 게이트 등)에 맵매칭(HMM)해 도로 밖으로 튀지 않게 표시
- 정상 주행 🟢 / 신호 대기 🟠 / 게이트 정체 🔴 마커와 정체 히트맵
- Deck.gl 3D 시점(0°~60° 틸트)과 터미널별 원클릭 줌

### ② 터미널 대기시간 예측
- 7개 피처로 XGBoost가 터미널별 대기 수준(원활 / 혼잡 / 심각) 예측
- 공회전 시간에 비례한 탄소 배출량 추정
- SHAP으로 정체 원인별 기여도 표시 (예: 물동량 급증, 게이트 검수 지연, 기상, 주변 교통)

### ③ What-If 시나리오 시뮬레이터
관제사가 버튼 하나로 상황을 바꿔 보고 대응을 미리 검증합니다.
- 평시 운영 / 태풍·강풍(크레인 가동률 제한) / 게이트 전산 장애(인근 터미널로 우회) / 초대형선 동시 입항(물동량 급증)

### ④ 게이트 AI 비전 데모
- 게이트 진입 차량의 번호판·컨테이너 규격(BIC)을 인식해 사전 예약(e-Slip)과 대조하는 흐름을 **데모 캔버스로 시각화** (`VisionAICanvas.jsx`)

### ⑤ 화물차 기사용 PWA
- 터미널 혼잡도 실시간 확인, 게이트 사전 예약, QR 게이트 패스, 대형 화물차 경로 안내(TTS)

### ⑥ 디지털 트윈 · 강화학습
- Unity ML-Agents(PPO)로 야드 트럭·안벽 크레인 에이전트를 학습시켜 컨테이너 상차 동선 최적화 실험 (`unity_rl_env/`)

### ⑦ 경제성 · ESG 리포트 (데모)
- 대기시간 단축 시나리오를 가정해 B/C 비율, 물류비 절감액, CO2 감축량을 계산해 보여주는 리포트 화면과 CSV 내보내기
- 화면의 수치는 가정값 기반 추정치입니다 (위 데이터 안내 참고)

---

## 🔥 기술적으로 고민한 점 (팀)

- **세 종류의 데이터를 각자 맞는 저장소로**: 고빈도 센서 로그는 MongoDB 시계열 컬렉션에 비동기로 적재하고, 터미널 경계 판정은 PostGIS `ST_Contains` 공간 쿼리로, 예측은 FastAPI로 분리했습니다.
- **서비스 분리와 원클릭 실행**: Node.js · FastAPI · DB를 컨테이너로 나누고 Docker Compose로 묶어 서비스 간 결합도를 낮췄습니다.
- **예측을 행동으로 연결**: 예측 결과가 대시보드 표시로 끝나지 않고, 혼잡도가 기준을 넘으면 Socket.IO로 기사 앱에 우회 경로를 바로 보냅니다.

자세한 문제 해결 과정은 [`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md)에 있습니다.

---

## 🛠 기술 스택

| 영역 | 기술 | 용도 |
|---|---|---|
| Frontend | React, Vite, Deck.gl, Tailwind | 3D 관제 대시보드 |
| Mobile | React PWA, Swift(iOS) | 기사용 앱, 위치 수집 |
| Backend | Node.js, Express, Socket.IO | API, 실시간 브로드캐스트, 맵매칭 |
| ML | Python, FastAPI, XGBoost, SHAP | 대기시간 · 탄소 배출 예측, 원인 분석 |
| Digital Twin | Unity 6, ML-Agents(PPO), C# | 야드 트럭 · 크레인 강화학습 시뮬레이터 |
| Database | MongoDB 7.0, PostgreSQL + PostGIS | 시계열 로그, 공간 지오펜싱 |
| DevOps | Docker, Docker Compose | 멀티 서비스 실행 |

---

## ▶️ 실행 방법

### Docker Compose (권장)
```bash
docker-compose up --build -d
docker-compose ps
```

### 개별 실행
```bash
# 1) ML 서버 (가상 데이터 생성 → 학습 → 서버)
cd ml_pipeline
pip install -r requirements.txt
python data_generator.py && python train.py
python -m uvicorn api_server:app --reload --port 8000   # http://localhost:8000/docs

# 2) 백엔드
cd backend && npm install && npm run dev                 # http://localhost:3000

# 3) 관제 대시보드
cd frontend && npm install && npm run dev                # http://localhost:5173

# 4) 기사용 PWA
cd mobile-pwa && npm install && npm run dev              # http://localhost:5174
```

---

## 📂 디렉터리 구조
```plaintext
├── frontend/          # React 관제 대시보드 (Deck.gl 3D, 시나리오, XAI)
├── mobile-pwa/        # 기사용 PWA (혼잡도, 예약, 내비게이션)
├── ios_app/           # iOS 네이티브 앱 (Swift)
├── backend/           # Node.js + Socket.IO, HMM 맵매칭
├── ml_pipeline/       # FastAPI, XGBoost 학습·추론, 가상 데이터 생성기
├── unity_rl_env/      # Unity ML-Agents 에이전트 (트럭, 크레인)
├── db-init/           # DB 초기화 스크립트
├── docker-compose.yml
└── TROUBLESHOOTING.md
```

---

## 🎯 향후 과제
- 부산항만공사 등 실제 운영 데이터 확보 후 모델 재학습 및 예측 정확도 검증
- 게이트 비전 데모를 실제 OCR 모델(YOLO + OCR)로 교체
