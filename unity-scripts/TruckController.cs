using UnityEngine;
using UnityEngine.AI;

public class TruckController : MonoBehaviour
{
    private NavMeshAgent agent;
    
    public bool isWaiting = false;
    public float waitTime = 0f;

    void Awake()
    {
        // Unity의 내비게이션 메쉬를 활용하여 목적지까지 길찾기 이동
        agent = GetComponent<NavMeshAgent>();
    }

    public void SetDestination(Transform destination)
    {
        agent.SetDestination(destination.position);
        isWaiting = false;
    }

    void Update()
    {
        // 목적지에 도달했는지 확인 (도착 시 오브젝트 파괴/삭제 처리하여 쌓임 방지)
        if (!agent.pathPending && agent.remainingDistance > 0f && agent.remainingDistance <= agent.stoppingDistance + 0.8f)
        {
            Destroy(gameObject, 0.5f); // 0.5초 후 깔끔하게 파괴
            return;
        }

        // 길은 막혔거나 터미널에 도달했으나 대기열에 걸려있는 상태(속도 0) 판별
        if (agent.velocity.sqrMagnitude < 0.1f && agent.remainingDistance > 0f)
        {
            isWaiting = true;
            waitTime += Time.deltaTime; // 멈춰있는 시간 누적
        }
        else
        {
            isWaiting = false;
        }
    }
}
