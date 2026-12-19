import random
from random import choice, sample, shuffle


def main():
    xs = [5, 6, 7, 8, 9]
    shuffle(xs)
    return [
        random.random(),
        random.uniform(1, 2.5),
        random.randint(1, 6),
        random.randrange(0, 100, 7),
        random.randrange(10),
        choice(xs),
        sample(range(20), 4),
        xs,
    ]
