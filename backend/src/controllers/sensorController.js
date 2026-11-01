import SensorLog from '../models/SensorLog.js';
import { updateRealTruck, snapToRoad } from '../services/socketService.js';
import axios from 'axios';

const FASTAPI_URL = process.env.FASTAPI_URL || 'http://127.0.0.1:8000/api/predict/wait-time';

// 센서 데이터가 들어올 때마다 AI 서버를 호출하면 트럭 수 × 전송 주기만큼 요청이 몰려
// ML 서버가 멈출 수 있으므로, 예측 결과를 5초간 캐시해 재사용합니다.
const PREDICTION_TTL_MS = 5000;
let cachedPrediction = null;
let cachedAt = 0;
let inflight = null;

export const saveSensorLog = async (req, res) => {
    try {
        const { truck_id, timestamp, raw_gps, imu } = req.body;

        // 필수 값 검증
        if (!truck_id || !raw_gps || !raw_gps.coordinates) {
            return res.status(400).json({ 
                message: 'Missing required fields: truck_id or raw_gps.coordinates' 
            });
        }

        // 1. 맵 매칭 (Snapping)
        // OpenStreetMap 실제 도로망(roadNetwork.js)의 가장 가까운 도로 위로 보정합니다.
        const rawLng = raw_gps.coordinates[0];
        const rawLat = raw_gps.coordinates[1];
        const [snappedLng, snappedLat] = snapToRoad(rawLng, rawLat);

        // 2. AI 서버 대기시간/탄소배출 예측 호출
        let predictionResult = cachedPrediction;
        if (Date.now() - cachedAt > PREDICTION_TTL_MS) {
            try {
                inflight = inflight || axios.post(FASTAPI_URL, {
                    cargo_volume: 2500, // 더미 데이터로 전송
                    temperature: 28.5,
                    precipitation: 0,
                    traffic_volume: 550,
                    terminal_code: 'PNC',
                    day_of_week: 'FRI',
                    time_block: '12-18'
                }, { timeout: 3000 });
                const aiResponse = await inflight;
                cachedPrediction = predictionResult = aiResponse.data;
                cachedAt = Date.now();
            } catch (e) {
                console.error("AI 서버 호출 실패:", e.message);
            } finally {
                inflight = null;
            }
        }

        // 3. MongoDB 저장
        try {
            const logData = {
                timestamp: timestamp ? new Date(timestamp) : new Date(),
                truck_id: truck_id,
                raw_gps: raw_gps,
                corrected_gps: { type: 'Point', coordinates: [snappedLng, snappedLat] },
                imu: imu,
                prediction: predictionResult ? {
                    predicted_wait_time_minutes: predictionResult.predicted_wait_time_minutes,
                    status: predictionResult.status,
                    co2_emissions_kg: predictionResult.co2_emissions_kg
                } : undefined
            };
            const newLog = new SensorLog(logData);
            await newLog.save();
        } catch (dbErr) {
            console.warn('⚠️ MongoDB 저장 건너뜀 (DB 연결 지연 또는 미연결):', dbErr.message);
        }

        // 4. WebSocket 업데이트를 위해 메모리 갱신
        const truckData = {
            ...req.body,
            truck_id: req.body.truck_id || req.body.truck_number,
            driver_name: req.body.driver_name || req.body.driverName || '김항만',
            truck_number: req.body.truck_number || req.body.truckNumber || req.body.truck_id,
            company: req.body.company || '스마트 해운물류',
            corrected_gps: [snappedLng, snappedLat],
            prediction: predictionResult,
            status: req.body.status || 'MOVING'
        };
        updateRealTruck(truckData);

        res.status(200).json({ 
            message: 'Sensor log processed and broadcasted successfully',
            truck_id: truck_id
        });
    } catch (error) {
        console.error('Failed to save sensor log:', error);
        res.status(500).json({ 
            message: 'Internal Server Error', 
            error: error.message 
        });
    }
};
