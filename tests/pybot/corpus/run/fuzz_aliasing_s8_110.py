def keep(v):
    return v

def main():
    a = [0]
    b = [0]
    c = [0]
    p = {'k': 0}
    q = {'k': 0}
    q.update(p)
    p = dict(p)
    a = list(a)
    return [a, b, c, p, q]
