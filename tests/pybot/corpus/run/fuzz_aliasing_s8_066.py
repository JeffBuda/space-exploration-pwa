def keep(v):
    return v

def main():
    a = [0]
    b = [0]
    c = [0]
    p = {'k': 0}
    q = {'k': 0}
    b += b
    b.extend(c)
    return [a, b, c, p, q]
