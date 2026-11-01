const http = require('http');

const SERVER_URL = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/sensor',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json'
    }
};

const NUM_TRUCKS = 50;
const COMPANIES = ['스마트 해운물류', '부산신항로지스', '한진특수수송', '현대글로벌물류'];

// 부산신항 육상 도로망 선분 (backend/src/utils/mapMatcher.js 의 ROUTES 와 동일)
const ROUTES = [
    { start: [128.8000, 35.0910], end: [128.8120, 35.0910] }, // PNIT 남측 육상 게이트 진입로
    { start: [128.8150, 35.0950], end: [128.8300, 35.0950] }, // PNC 북측 배후 육상도로 (신항북로)
    { start: [128.8000, 35.1000], end: [128.8250, 35.1000] }, // 웅동 배후단지 육상도로 (계발로)
    { start: [128.8300, 35.0820], end: [128.8400, 35.0850] }  // HJNC 동측 육상도로
];
const SEND_INTERVAL_MS = 2000; // 전송 주기 (너무 짧으면 서버 부하 증가)

// 50대 트럭을 도로 위 임의 지점에 배치하고, 각자 속도를 부여해 도로를 따라 왕복 주행
const trucks = Array.from({ length: NUM_TRUCKS }).map((_, i) => {
    const routeIdx = i % ROUTES.length;
    const r = ROUTES[routeIdx];
    const routeMeters = Math.hypot(r.end[0] - r.start[0], r.end[1] - r.start[1]) * 100000;
    const metersPerSec = 8 + Math.random() * 9; // 약 30~60km/h
    return {
        id: `부산 ${80 + (i % 10)}바 ${1000 + i}`,
        driver_name: `기사_${i + 1}`,
        truck_number: `부산 ${80 + (i % 10)}바 ${1000 + i}`,
        company: COMPANIES[i % COMPANIES.length],
        routeIdx,
        progress: Math.random(),
        step: (metersPerSec * SEND_INTERVAL_MS / 1000 / routeMeters) * (Math.random() > 0.5 ? 1 : -1),
        stopTicks: 0,
        lat: 0, lng: 0,
    };
});

const moveTruck = (truck) => {
    if (truck.stopTicks > 0) {
        truck.stopTicks--;          // 게이트 대기열/신호 대기로 정차 중
    } else {
        truck.progress += truck.step;
        if (truck.progress >= 1 || truck.progress <= 0) {
            truck.progress = Math.max(0, Math.min(1, truck.progress));
            truck.step *= -1;                                   // 게이트 도착 → 회차
            truck.stopTicks = Math.round((15 + Math.random() * 30) * 1000 / SEND_INTERVAL_MS); // 15~45초 대기
        } else if (Math.random() > 0.97) {
            truck.stopTicks = Math.round((3 + Math.random() * 5) * 1000 / SEND_INTERVAL_MS);   // 3~8초 신호 대기
        }
    }
    const r = ROUTES[truck.routeIdx];
    // GPS 오차를 흉내낸 미세 노이즈(약 ±3m) — 서버의 맵 매칭이 도로 위로 보정
    truck.lng = r.start[0] + (r.end[0] - r.start[0]) * truck.progress + (Math.random() - 0.5) * 0.00006;
    truck.lat = r.start[1] + (r.end[1] - r.start[1]) * truck.progress + (Math.random() - 0.5) * 0.00006;
};

const sendPayload = (truck) => {
    moveTruck(truck);

    const payload = JSON.stringify({
        truck_id: truck.id,
        driver_name: truck.driver_name,
        truck_number: truck.truck_number,
        company: truck.company,
        timestamp: new Date().toISOString(),
        raw_gps: {
            type: "Point",
            coordinates: [truck.lng, truck.lat]
        },
        status: truck.stopTicks > 0 ? "WAITING" : "MOVING",
        imu: { accelX: Math.random(), accelY: Math.random(), yaw: Math.random() }
    });

    const req = http.request(SERVER_URL, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            if (res.statusCode !== 200) {
                console.error(`[${truck.id}] 에러 응답: ${res.statusCode} - ${data}`);
            }
        });
    });

    req.on('error', (e) => {
        console.error(`[${truck.id}] 서버 접속 에러: ${e.message}`);
    });

    req.write(payload);
    req.end();
};

let sendCount = 0;

const runTest = () => {
    sendCount++;
    trucks.forEach(truck => sendPayload(truck));
    console.log(`[Load Test] 50대 트럭 육상 도로 전송 중... (누적: ${sendCount * NUM_TRUCKS}건)`);
};

console.log(`🚀 50대 트럭 실 육상 도로 부하 테스트 시작!`);
runTest();
setInterval(runTest, SEND_INTERVAL_MS);
