# ==============================================================================
# [Bronze] 10811. 바구니 뒤집기
# - 플랫폼: Baekjoon
# - 난이도: Bronze
# - 풀이 날짜: (기존 파일에 적힌 날짜·시간 그대로 유지)
# - 언어: Python
# - 문제 링크: https://www.acmicpc.net/problem/10811
# ==============================================================================

N, M = map(int, input().split())
basket = [i for i in range(1, N + 1)]

for _ in range(M):
    i, j = map(int, input().split())
    temp = basket[i - 1 : j]
    temp.reverse()
    basket[i - 1 : j] = temp
print(*basket)
