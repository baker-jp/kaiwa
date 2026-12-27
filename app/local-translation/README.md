# English translation on Windows x64

In Settings, open the speaking and listening group and look below the English translation controls. Local translation starts off. Picking a model shows the sources and size. Only the download button starts the transfer. The choice takes effect after all files pass verification. Turn it off to stop the worker and keep the installed files for later use.

Both the button and live captions use `translate.cjs`. A successful local request sends only the Japanese line to the local process and gives English without vocabulary notes. On failure the usual AI path may send the line and the previous turn to the AI provider. Conversation and speech generation do not wait for this queue.

## Candidate downloads

Decimal MB. The byte counts come from the pinned file manifests in [catalog.json](catalog.json). They include the tokenizer pair, vocabulary and configuration. The first installation adds 50,238,993 bytes for the shared [embedded Python](https://www.python.org/ftp/python/3.13.16/) and [PyPI](https://pypi.org/project/ctranslate2/) packages. These are transfer sizes. Extracted files and working memory have different sizes.

| Japanese to English, INT8 | License | Model bytes | First download | Peak RAM | Warm p50 / p95 | Quality on 40 lines |
| --- | --- | ---: | ---: | --- | --- | --- |
| [FuguMT](https://huggingface.co/pankotaro/fugumt-ja-en-ct2-int8/tree/791ad4b3304250f06c1da4fb92258dfaf1483df4) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 63,896,969 | 114.14 MB | pending | pending | pending |
| [OPUS-MT](https://huggingface.co/manancode/opus-mt-jap-en-ctranslate2-android/tree/d8101f79f51690652331626ca4a4430c1d42cdca) | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) | 72,783,549 | 123.02 MB | pending | pending | pending |

Both licenses allow commercial use subject to their terms. [s-taka's FuguMT](https://huggingface.co/staka/fugumt-ja-en) was converted to INT8 by [pankotaro](https://huggingface.co/pankotaro/fugumt-ja-en-ct2-int8). Keep attribution and share distributed adaptations under the same license. [Helsinki-NLP's OPUS-MT](https://huggingface.co/Helsinki-NLP/opus-mt-jap-en) was converted by [manancode](https://huggingface.co/manancode/opus-mt-jap-en-ctranslate2-android). Preserve applicable license and notice files on redistribution. Kaiwa fetches the files directly from the named sources on request.

FuguMT saves 8,886,580 bytes. Neither candidate was installed in the development copy. The repository rules prohibit downloading models without an exception. No timing, memory or quality results from stand-ins are included.

## How to reproduce the comparison

[The test set](../test/translation-40.json) contains 40 original spoken Japanese lines paired with natural English references. It includes dropped subjects, casual contractions, requests, negation, time, direction and numbers.

* `node tools/translation-bench.cjs` prints the sources, total and exact consent command. It makes no network requests.
* After approval, the printed command installs both models and one runtime in a fresh temporary directory (186,919,511 bytes total), prints JSON to stdout, then removes the temporary installation. Redirect stdout to save the results.
* With both already installed, `node tools/translation-bench.cjs --installed data/local-translation` uses them in place without downloading or removing files.

The harness runs the same [CTranslate2 worker](worker.py) once per model, serially, with two CPU threads, INT8, beam size 3 and no GPU. Cold time includes process startup and a separate warmup sentence. Warm mean, p50 and p95 use all 40 single requests including IPC, with nearest-rank percentiles. The Windows working set and peak working set cover the worker, interpreter and DLLs. The JSON includes CPU, OS, revision and all outputs. No AI fallback participates.

Mean sentence chrF2 (0–100) uses lowercase English without whitespace, clipped character n-gram counts up to order six, and recall weight four. Rejected output scores zero. This measures similarity to one reference and can penalize valid paraphrases. Check each output for preserved meaning, especially who did what, negation, times and numbers.

## Operation

The installer checks lengths and pinned SHA-256 digests or Git blob IDs before publishing versioned folders under `data/local-translation`. The active choice lives in `data/translation.json`. No system Python or pip installation is needed. The worker starts on demand at below-normal priority and exits after three idle minutes. A cold request has 12 seconds and a warm one has four. If the process fails, local retries pause for 30 seconds while the usual translation path remains available.
