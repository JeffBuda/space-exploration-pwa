def keep(v):
    return v

def main():
    a = [0]
    b = [0]
    c = [0]
    p = {'k': 0}
    q = {'k': 0}
    q.update(p)
    c[0] = b
    a = b
    c = list(a)
    c.append(5)
    return [a, b, c, p, q]
