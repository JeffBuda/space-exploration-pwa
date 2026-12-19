def main():
    found = None
    for i in range(10 ** 9):
        if i * i > 50:
            found = i
            break
    return found
