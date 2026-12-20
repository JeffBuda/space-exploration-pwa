def keep(v):
    return v

def main():
    a = [0]
    b = [0]
    c = [0]
    p = {'k': 0}
    q = {'k': 0}
    p.update(q)
    q['k'] = 8
    c = list(b)
    return [a, b, c, p, q]
