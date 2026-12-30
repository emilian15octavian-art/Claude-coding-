# The agent runs a real shell command through a scripted model and hands in the answer.
import os; os.environ['MSWEA_SILENT_STARTUP']='1'
from minisweagent.environments.local import LocalEnvironment
from minisweagent.agents.default import DefaultAgent
from minisweagent.models.test_models import DeterministicModel, make_output
e = LocalEnvironment(); assert '42' in e.execute({'command': 'echo $((6*7))'})['output']
m = DeterministicModel(outputs=[make_output('go', [{'command': 'echo COMPLETE_TASK_AND_SUBMIT_FINAL_OUTPUT; echo 42'}])])
r = DefaultAgent(m, e, system_template='s', instance_template='{{task}}').run('sum'); assert '42' in str(r); print('ok')
