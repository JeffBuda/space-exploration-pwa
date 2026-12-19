def main():
    xs = [1, 2, 3, 4]
    xs[0] = 10
    xs[-1] = 40
    xs[1] += 5
    xs[2] *= 3
    grid = [[0, 0, 0], [0, 0, 0]]
    grid[1][2] = 7
    grid[0][0] += 4
    grid[-1][-3] = 9
    table = {"a": [1, 2], "b": [3]}
    table["a"][1] = 20
    table["b"].append(4)
    table["c"] = [5]
    table["c"][0] += 1
    first, second = 1, 2
    swap = [first, second]
    swap[0], swap[1] = swap[1], swap[0]
    return [list(xs), [list(grid[0]), list(grid[1])], dict(table), list(swap)]
