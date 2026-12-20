def keep(v):
    return v

def main():
    a = [0]
    b = [0]
    c = [0]
    p = {'k': 0}
    q = {'k': 0}
    q.update(p)
    for t in b:
        if len(a) < 6:
            a.append(6)
    return [a, b, c, p, q]
