using UnityEngine;
using Unity.MLAgents;
using Unity.MLAgents.Sensors;
using Unity.MLAgents.Actuators;

[RequireComponent(typeof(Rigidbody))]
public class TruckAgent : Agent
{
    public Transform targetTerminal; // 목표 터미널 (목적지)
    public float moveSpeed = 10f;
    public float turnSpeed = 100f;

    private Rigidbody rb;
    private float initialDistance; // 시작 시 목적지까지의 거리

    public override void Initialize()
    {
        rb = GetComponent<Rigidbody>();
    }

    private void EnsureTargetTerminal()
    {
        if (targetTerminal == null)
        {
            // 씬에서 Terminal_A 또는 임의의 터미널 검색
            GameObject foundTerminal = GameObject.Find("Terminal_A");
            if (foundTerminal == null) foundTerminal = GameObject.Find("Terminal_B");
            if (foundTerminal == null) foundTerminal = GameObject.Find("Terminal_C");
            
            if (foundTerminal != null)
            {
                targetTerminal = foundTerminal.transform;
            }
            else
            {
                // 없으면 자동 생성하여 위치 할당
                GameObject dummyTarget = new GameObject("TargetTerminal_AutoCreated");
                targetTerminal = dummyTarget.transform;
            }
        }
    }

    public override void OnEpisodeBegin()
    {
        if (rb == null) rb = GetComponent<Rigidbody>();
        EnsureTargetTerminal();

        // 1. 트럭과 타겟의 위치 초기화
        transform.localPosition = new Vector3(Random.Range(-20f, 20f), 0, Random.Range(-20f, 20f));
        transform.localRotation = Quaternion.Euler(0, Random.Range(0, 360f), 0);
        if (rb != null)
        {
            rb.linearVelocity = Vector3.zero;
            rb.angularVelocity = Vector3.zero;
        }

        if (targetTerminal != null)
        {
            targetTerminal.localPosition = new Vector3(Random.Range(-40f, 40f), 0, Random.Range(-40f, 40f));
            initialDistance = Vector3.Distance(transform.localPosition, targetTerminal.localPosition);
        }
    }

    // 2. 환경 관측 (Observation)
    public override void CollectObservations(VectorSensor sensor)
    {
        EnsureTargetTerminal();
        Vector3 targetPos = (targetTerminal != null) ? targetTerminal.localPosition : transform.localPosition;

        // 목표까지의 상대적 거리 (Vector3)
        Vector3 directionToTarget = (targetPos - transform.localPosition).normalized;
        sensor.AddObservation(directionToTarget.x);
        sensor.AddObservation(directionToTarget.z);
        
        // 현재 내 트럭의 속도 (Vector3)
        Vector3 vel = (rb != null) ? rb.linearVelocity : Vector3.zero;
        sensor.AddObservation(vel.x);
        sensor.AddObservation(vel.z);

        // 현재 목적지까지 남은 절대 거리
        sensor.AddObservation(Vector3.Distance(transform.localPosition, targetPos));
    }

    // 3. 행동 및 보상 처리 (Action & Reward)
    public override void OnActionReceived(ActionBuffers actionBuffers)
    {
        EnsureTargetTerminal();
        Vector3 targetPos = (targetTerminal != null) ? targetTerminal.localPosition : transform.localPosition;

        // Discrete Actions (또는 Continuous)
        // [0]: 직진/후진 (1=직진, 2=후진, 0=정지)
        // [1]: 좌우 조향 (1=우, 2=좌, 0=유지)
        
        float moveAxis = 0f;
        float turnAxis = 0f;

        int moveAction = actionBuffers.DiscreteActions[0];
        int turnAction = actionBuffers.DiscreteActions[1];

        if (moveAction == 1) moveAxis = 1f;
        else if (moveAction == 2) moveAxis = -1f;

        if (turnAction == 1) turnAxis = 1f;
        else if (turnAction == 2) turnAxis = -1f;

        // 물리적 이동 적용
        transform.Rotate(transform.up, turnAxis * turnSpeed * Time.deltaTime);
        if (rb != null)
        {
            rb.AddForce(transform.forward * moveAxis * moveSpeed, ForceMode.Acceleration);
        }

        // 시간 페널티 (정체 구간에서 가만히 있으면 페널티 누적)
        AddReward(-0.001f);

        // 거리 기반 보상 로직
        float currentDistance = Vector3.Distance(transform.localPosition, targetPos);
        
        // 터미널 도착 성공!
        if (currentDistance < 2.5f)
        {
            AddReward(1.0f);
            EndEpisode(); // 한 사이클 종료 (새로운 트럭으로 리스폰)
        }
    }

    // 4. 인간(개발자) 수동 조작 테스트용 (새로운 Input System 및 기존 Input 예외 방지)
    public override void Heuristic(in ActionBuffers actionsOut)
    {
        var discreteActionsOut = actionsOut.DiscreteActions;
        discreteActionsOut[0] = 0;
        discreteActionsOut[1] = 0;

        try
        {
            if (Input.GetKey(KeyCode.W)) discreteActionsOut[0] = 1;
            else if (Input.GetKey(KeyCode.S)) discreteActionsOut[0] = 2;

            if (Input.GetKey(KeyCode.D)) discreteActionsOut[1] = 1;
            else if (Input.GetKey(KeyCode.A)) discreteActionsOut[1] = 2;
        }
        catch (System.Exception)
        {
            // Unity 6 New Input System 패키지 사용 시 구형 Input API 호출 예외 무시
        }
    }

    // 5. 충돌 감지 (벽이나 다른 트럭에 부딪히면 페널티)
    private void OnCollisionEnter(Collision collision)
    {
        if (collision.gameObject.CompareTag("Wall") || collision.gameObject.CompareTag("Truck"))
        {
            AddReward(-1.0f); // 충돌 페널티
            EndEpisode(); // 사고 발생 시 해당 트럭 리셋
        }
    }
}
