def keep(v):
    return v

def main():
    a = [0]
    b = [0]
    c = [0]
    p = {'k': 0}
    q = {'k': 0}
    a.append(8)
    b.append(7)
    a += b
    p.update(p)
    return [a, b, c, p, q]
