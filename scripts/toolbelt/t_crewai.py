# A two-agent crew runs start to finish on a stand-in model (no key, nothing leaves the machine).
import os; os.environ.update(CREWAI_DISABLE_TELEMETRY='true',OTEL_SDK_DISABLED='true',CREWAI_TRACING_ENABLED='false')
from crewai import Agent, Task, Crew, BaseLLM
class Fake(BaseLLM):
    def call(self, messages, **k): return 'Thought: done\nFinal Answer: hook ready'
m = Fake(model='fake'); a = [Agent(role=r, goal='write a hook', backstory='x', llm=m) for r in ('scout', 'writer')]
t = [Task(description='hook', expected_output='line', agent=x) for x in a]
r = Crew(agents=a, tasks=t).kickoff(); assert 'hook ready' in str(r) and len(r.tasks_output) == 2; print('ok')
