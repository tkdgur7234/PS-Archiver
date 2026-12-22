# ==============================================================================
# [Bronze 2] 1009. 분산처리
# - 플랫폼: Baekjoon
# - 난이도: Bronze 2
# - 풀이 날짜: 2026-12-22 22:24
# - 언어: Python
# - 문제 링크: https://www.acmicpc.net/problem/1009
# ==============================================================================

import sys
input = sys.stdin.readline

T = int(input())

for _ in range(T):
    a, b = map(int, input().split())
    res = pow(a, b, 10)
    print(10 if res == 0 else res)