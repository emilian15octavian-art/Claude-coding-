from typing import TypedDict
from langgraph.graph import StateGraph, START, END
class S(TypedDict):
    n: int
g = StateGraph(S); g.add_node("x", lambda s: {"n": s["n"] * 7}); g.add_edge(START, "x"); g.add_edge("x", END)
assert g.compile().invoke({"n": 6})["n"] == 42
