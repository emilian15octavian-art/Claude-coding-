"""Shrink MiDaS v2.1 small (MIT) from 64 MB to 17 MB for the phone: dynamic uint8 weight quantisation.
Usage: python3 -I scripts/quantize-depth.py <in.onnx> <out.onnx>   (needs: pip install onnxruntime onnx)
The output is byte-for-byte repeatable, so build-web.mjs pins its SHA-256."""
import sys
from onnxruntime.quantization import quantize_dynamic, QuantType

quantize_dynamic(sys.argv[1], sys.argv[2], weight_type=QuantType.QUInt8)
