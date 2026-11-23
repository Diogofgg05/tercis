"""Compatibility entry point: never assign a family photograph to every variant."""
import pathlib,runpy
runpy.run_path(str(pathlib.Path(__file__).with_name("download-abb-product-photos.py")),run_name="__main__")
