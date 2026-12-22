"""Generator i "ludzki" oceniacz sudoku dla aplikacji Sudoku.

Ocenianie: rozwiązuje łamigłówkę po kolei technikami (pojedynki, zablokowani kandydaci,
pary/trójki nagie i ukryte, X-wing, Simple Coloring) i wypisuje, które były potrzebne.
Nigdy nie wypisuje rozwiązania – użytkownik rozwiązuje sam.

Użycie:
  python3 tools/grade.py grade <81 znaków>
  python3 tools/grade.py gen --need coloring --avoid x-wing,"naked 3","hidden 3" --count 3 --seconds 120
"""
import random, sys, itertools

R = [i // 9 for i in range(81)]; C = [i % 9 for i in range(81)]; B = [(i // 27) * 3 + (i % 9) // 3 for i in range(81)]
UNITS = [[i for i in range(81) if R[i] == k] for k in range(9)] + \
        [[i for i in range(81) if C[i] == k] for k in range(9)] + \
        [[i for i in range(81) if B[i] == k] for k in range(9)]
PEERS = [set(j for j in range(81) if j != i and (R[i] == R[j] or C[i] == C[j] or B[i] == B[j])) for i in range(81)]

def count_solutions(g, limit=2):
    g = g[:]; n = [0]
    def rec():
        best, bc = -1, None
        for i in range(81):
            if not g[i]:
                c = {1,2,3,4,5,6,7,8,9} - {g[p] for p in PEERS[i]}
                if best < 0 or len(c) < len(bc):
                    best, bc = i, c
                    if len(c) <= 1: break
        if best < 0:
            n[0] += 1; return n[0] >= limit
        for d in bc:
            g[best] = d
            if rec(): return True
        g[best] = 0
        return False
    rec(); return n[0]

def full_grid():
    g = [0]*81
    def rec(i):
        if i == 81: return True
        ds = list(range(1,10)); random.shuffle(ds)
        for d in ds:
            if all(g[p] != d for p in PEERS[i]):
                g[i] = d
                if rec(i+1): return True
        g[i] = 0
        return False
    rec(0); return g

# ---- human-style grader ----
def grade(puzzle):
    g = puzzle[:]
    cand = [set() if g[i] else {1,2,3,4,5,6,7,8,9} - {g[p] for p in PEERS[i]} for i in range(81)]
    used = []
    def place(i, d):
        g[i] = d; cand[i] = set()
        for p in PEERS[i]: cand[p].discard(d)
    def singles():
        for i in range(81):
            if not g[i] and len(cand[i]) == 1:
                place(i, next(iter(cand[i]))); return 'naked single'
        for u in UNITS:
            for d in range(1,10):
                ps = [i for i in u if d in cand[i]]
                if len(ps) == 1: place(ps[0], d); return 'hidden single'
        return None
    def locked():
        ch = False
        for u in UNITS:
            for d in range(1,10):
                ps = [i for i in u if d in cand[i]]
                if len(ps) < 2: continue
                for key in (R, C, B):
                    if len({key[i] for i in ps}) == 1:
                        k = key[ps[0]]
                        for j in range(81):
                            if key[j] == k and j not in u and d in cand[j]:
                                cand[j].discard(d); ch = True
                if ch: return 'locked candidates'
        return None
    def subsets(size):
        for u in UNITS:
            empt = [i for i in u if cand[i]]
            for combo in itertools.combinations(empt, size):
                s = set().union(*(cand[i] for i in combo))
                if len(s) == size:
                    ch = False
                    for j in empt:
                        if j not in combo and cand[j] & s:
                            cand[j] -= s; ch = True
                    if ch: return f'naked {size}'
            for ds in itertools.combinations(range(1,10), size):
                cells = {i for i in u for d in ds if d in cand[i]}
                if len(cells) == size and all(any(d in cand[i] for i in u) for d in ds):
                    ch = False
                    for i in cells:
                        extra = cand[i] - set(ds)
                        if extra: cand[i] -= extra; ch = True
                    if ch: return f'hidden {size}'
        return None
    def xwing():
        for d in range(1,10):
            for a, b in ((R, C), (C, R)):
                lines = {}
                for k in range(9):
                    ps = [i for i in range(81) if a[i] == k and d in cand[i]]
                    if len(ps) == 2: lines[k] = tuple(sorted(b[i] for i in ps))
                for k1, k2 in itertools.combinations(lines, 2):
                    if lines[k1] == lines[k2]:
                        ch = False
                        for j in range(81):
                            if b[j] in lines[k1] and a[j] not in (k1, k2) and d in cand[j]:
                                cand[j].discard(d); ch = True
                        if ch: return 'x-wing'
        return None
    def coloring():
        for d in range(1,10):
            links = {}
            for u in UNITS:
                ps = [i for i in u if d in cand[i]]
                if len(ps) == 2:
                    links.setdefault(ps[0], set()).add(ps[1]); links.setdefault(ps[1], set()).add(ps[0])
            seen = set()
            for start in links:
                if start in seen: continue
                col = {start: 0}; stack = [start]
                while stack:
                    x = stack.pop()
                    for y in links[x]:
                        if y not in col: col[y] = 1 - col[x]; stack.append(y)
                seen |= set(col)
                if len(col) < 4: continue
                # wrap
                for c in (0, 1):
                    same = [i for i in col if col[i] == c]
                    if any(j in PEERS[i] for i, j in itertools.combinations(same, 2)):
                        for i in same: cand[i].discard(d)
                        return 'simple coloring (wrap)'
                # trap
                ch = False
                for j in range(81):
                    if d in cand[j] and j not in col:
                        cs = {col[p] for p in PEERS[j] if p in col}
                        if cs == {0, 1}: cand[j].discard(d); ch = True
                if ch: return 'simple coloring (trap)'
        return None
    steps = [singles, locked, lambda: subsets(2), lambda: subsets(3), xwing, coloring]
    while True:
        if all(g): return used, True
        for s in steps:
            r = s()
            if r: used.append(r); break
        else:
            return used, False

def make():
    sol = full_grid(); p = sol[:]
    cells = list(range(81)); random.shuffle(cells)
    for i in cells:
        j = 80 - i
        if not p[i]: continue
        a, b = p[i], p[j]; p[i] = p[j] = 0
        if count_solutions(p) != 1: p[i], p[j] = a, b
    return p

TECH = ['naked single', 'hidden single', 'locked candidates', 'naked 2', 'hidden 2',
        'naked 3', 'hidden 3', 'x-wing', 'simple coloring (wrap)', 'simple coloring (trap)']

if __name__ == '__main__':
    import argparse, time
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    g = sub.add_parser('grade'); g.add_argument('code')
    n = sub.add_parser('gen')
    n.add_argument('--need', default='', help='fragment nazwy techniki, która musi wystąpić, np. coloring')
    n.add_argument('--avoid', default='', help='techniki zabronione, po przecinku')
    n.add_argument('--count', type=int, default=3)
    n.add_argument('--seconds', type=int, default=120)
    n.add_argument('--seed', type=int)
    a = ap.parse_args()
    if a.cmd == 'grade':
        p = [0 if c == '.' else int(c) for c in a.code if c in '0123456789.']
        assert len(p) == 81, 'kod musi mieć 81 znaków'
        print('rozwiązań:', count_solutions(p, 3), '(3 = co najmniej 3)')
        used, ok = grade(p)
        print('rozwiązane technikami' if ok else 'utknęło – potrzebna trudniejsza technika')
        for t in TECH:
            if t in used: print(f'  {t}: {used.count(t)}')
    else:
        if a.seed is not None: random.seed(a.seed)
        avoid = {x.strip() for x in a.avoid.split(',') if x.strip()}
        t0 = time.time(); found = 0
        while time.time() - t0 < a.seconds and found < a.count:
            p = make(); used, ok = grade(p)
            if not ok or avoid & set(used): continue
            if a.need and not any(a.need in u for u in used): continue
            found += 1
            print(''.join(map(str, p)), sum(1 for x in p if x), 'cyfr', sorted(set(used)), flush=True)
