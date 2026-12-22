# ==============================================================================
# [Unknown] 1157. 단어 공부
# - 플랫폼: Baekjoon
# - 난이도: Bronze 1
# - 풀이 날짜: 2026-12-22 17:43
# - 언어: Python
# - 문제 링크: https://www.acmicpc.net/problem/1157
# ==============================================================================

t = input()
alpha = {}

t = t.upper()
for c in t:
    if c not in alpha:
        alpha[c] = 1
    else:
        alpha[c] += 1

sorted_alpha = sorted(alpha.items(), key=lambda x: x[1], reverse=True)

if len(sorted_alpha) >= 2 and sorted_alpha[0][1] == sorted_alpha[1][1]:
    print("?")
else:
    print(sorted_alpha[0][0])
