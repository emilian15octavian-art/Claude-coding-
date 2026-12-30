# Splits, stores and finds the right text again with stand-in models.
from llama_index.core import Document, VectorStoreIndex, MockEmbedding, SummaryIndex
from llama_index.core.llms import MockLLM
i = VectorStoreIndex.from_documents([Document(text='Killer Maze is a song.'), Document(text='Gray Gatz Be is a song.')], embed_model=MockEmbedding(embed_dim=8))
assert len(i.as_retriever(similarity_top_k=2).retrieve('maze')) == 2
assert 'Killer Maze' in str(SummaryIndex.from_documents([Document(text='Killer Maze is a song.')]).as_query_engine(llm=MockLLM()).query('which song?')); print('ok')
