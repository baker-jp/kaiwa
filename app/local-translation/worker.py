"""One offline Japanese to English translator. JSON lines on standard I/O only."""
import json
import os
from pathlib import Path
import sys

os.environ.update(OMP_WAIT_POLICY="PASSIVE", OPENBLAS_NUM_THREADS="1")
import ctranslate2
import sentencepiece as spm

folder = Path(sys.argv[1])
source = spm.SentencePieceProcessor(model_proto=(folder / "source.spm").read_bytes())
target = spm.SentencePieceProcessor(model_proto=(folder / "target.spm").read_bytes())
model = ctranslate2.Translator(str(folder), device="cpu", compute_type="int8",
                              inter_threads=1, intra_threads=2)


def translate(text):
    pieces = source.encode(text, out_type=str) + ["</s>"]
    if len(pieces) > 512:
        raise ValueError("long input")
    limit = min(512, 4 * len(pieces) + 32)
    result = model.translate_batch([pieces], beam_size=3, max_decoding_length=limit,
                                   max_input_length=512, disable_unk=True)[0]
    tokens = result.hypotheses[0]
    if len(tokens) >= limit:
        raise ValueError("truncated output")
    return target.decode(tokens).strip()


def memory():
    # Benchmark only. Working set includes the interpreter, runtime and DLLs.
    import ctypes as c
    from ctypes import wintypes as w

    class Counters(c.Structure):
        _fields_ = [("cb", w.DWORD), ("faults", w.DWORD), ("peak", c.c_size_t),
                    ("working", c.c_size_t), ("rest", c.c_size_t * 6)]

    counters = Counters()
    info = c.WinDLL("psapi").GetProcessMemoryInfo
    info.argtypes = [w.HANDLE, c.POINTER(Counters), w.DWORD]
    if not info(w.HANDLE(-1), c.byref(counters), c.sizeof(counters)):
        raise c.WinError()
    return {"working": counters.working, "peak": counters.peak}


for line in sys.stdin:
    try:
        request = json.loads(line)
        reply = memory() if request.get("memory") else {"en": translate(request["ja"])}
    except Exception:
        reply = {"error": True}
    print(json.dumps(reply), flush=True)
