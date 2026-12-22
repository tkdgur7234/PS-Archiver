# ==============================================================================
# [Unknown] 10811. Problem 10811
# - 플랫폼: Baekjoon
# - 난이도: Unknown
# - 풀이 날짜: 2026-12-18 20:17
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
