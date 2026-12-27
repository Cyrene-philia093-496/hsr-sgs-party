"""
Cross-Platform Model Hub, Hardware Probe, Resumable Multi-Mirror Downloader & Scheme-A Open TTS Slot Manager.

Design principles (Open-Source Release / Scheme A):
  - Zero copyrighted character voice weights or voice URLs are bundled or hardcoded.
  - LLM pack (ib_s258 GGUF Q8_0 / Q6_K / Q4_K_M + 8 self-trained GGUF LoRAs) is fetched on demand
    from configurable dual mirrors (ModelScope CN + Hugging Face / HF-Mirror) with HTTP Range resume.
  - TTS is strictly an open plugin slot: players play smoothly out-of-the-box with text bubbles + WebAudio SFX,
    and may optionally connect their own local GPT-SoVITS service (`api_v2` / `tts_service`), scan a local
    `voices/<hero_id>/` folder, or paste a user-supplied compatible manifest URL.
  - Works identically on Windows and Linux without PyTorch or heavy ML dependencies.
"""
from __future__ import annotations

import atexit
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import stat
import subprocess
import tarfile
import threading
import time
from typing import Any, Callable
import urllib.error
import urllib.parse
import urllib.request
import zipfile

HERO_VOICE_SLOTS: list[dict[str, str]] = [
    {"hero_id": "silverwolf", "name": "银狼"},
    {"hero_id": "sparkle", "name": "花火"},
    {"hero_id": "march7th", "name": "三月七"},
    {"hero_id": "aventurine", "name": "砂金"},
    {"hero_id": "firefly", "name": "流萤"},
    {"hero_id": "kafka", "name": "卡芙卡"},
    {"hero_id": "jingyuan", "name": "景元"},
]
VALID_VOICE_HERO_IDS = {h["hero_id"] for h in HERO_VOICE_SLOTS}
ALLOWED_VOICE_EXTS = {".ckpt", ".pth", ".wav", ".mp3", ".flac", ".ogg", ".json", ".txt"}

DEFAULT_LLM_MANIFEST: dict[str, Any] = {
    "schema_version": 1,
    "project": "HSR-x-SGS",
    "base_model_license": "Apache-2.0 (Qwen3.5-2B base + self-trained game LoRAs)",
    "mirrors": {
        "modelscope": {
            "label": "魔搭 ModelScope（国内优先）",
            "repo": "philia093496/hsr-sgs-llm-gguf",
            "url_template": "https://modelscope.cn/api/v1/models/{repo}/repo?Revision=master&FilePath={path}",
        },
        "hf_mirror": {
            "label": "HF-Mirror（国内备用）",
            "repo": "Cyrene-philia093496/hsr-sgs-llm-gguf",
            "url_template": "https://hf-mirror.com/{repo}/resolve/main/{path}",
        },
        "huggingface": {
            "label": "Hugging Face（海外直连）",
            "repo": "Cyrene-philia093496/hsr-sgs-llm-gguf",
            "url_template": "https://huggingface.co/{repo}/resolve/main/{path}",
        },
    },
    "llama_runtime": {
        "tag": "b13721",
        "github_base": "https://github.com/ggml-org/llama.cpp/releases/download/b13721",
        "mirror_prefixes_cn": ["https://ghfast.top/", "https://gh-proxy.com/", ""],
        "mirror_prefixes_global": ["", "https://ghfast.top/", "https://gh-proxy.com/"],
        "platforms": {
            "windows_x64": {
                "label": "Windows x64 通用显卡加速版 (Vulkan · 支持 NVIDIA/AMD/Intel)",
                "asset": "llama-b13721-bin-win-vulkan-x64.zip",
                "size_bytes": 46000000,
                "gpu_offload": True,
            },
            "windows_arm64": {
                "label": "Windows ARM64 (Vulkan)",
                "asset": "llama-b13721-bin-win-vulkan-arm64.zip",
                "size_bytes": 40000000,
                "gpu_offload": True,
            },
            "linux_x64": {
                "label": "Linux x64 通用显卡加速版 (Vulkan)",
                "asset": "llama-b13721-bin-ubuntu-vulkan-x64.tar.gz",
                "size_bytes": 52000000,
                "gpu_offload": True,
            },
            "macos_arm64": {
                "label": "macOS Apple Silicon (Metal GPU)",
                "asset": "llama-b13721-bin-macos-arm64.tar.gz",
                "size_bytes": 40000000,
                "gpu_offload": True,
            },
        },
    },
    "quant_tiers": {
        "Q8_0": {
            "id": "Q8_0",
            "title": "推荐版 Q8_0（台词与策略零损）",
            "vram_hint": "建议 ≥ 6 GB 显存（实测总占约 4.3 GB）",
            "min_vram_mb": 6000,
            "file": {
                "path": "ib_s258_Q8_0.gguf",
                "local_rel": "gguf/ib_s258_Q8_0.gguf",
                "size_bytes": 2012009120,
                "sha256": "",
            },
        },
        "Q6_K": {
            "id": "Q6_K",
            "title": "平衡版 Q6_K（省显存高还原）",
            "vram_hint": "建议 6–8 GB 显存",
            "min_vram_mb": 4800,
            "file": {
                "path": "ib_s258_Q6_K.gguf",
                "local_rel": "gguf/ib_s258_Q6_K.gguf",
                "size_bytes": 1556387488,
                "sha256": "",
            },
        },
        "Q4_K_M": {
            "id": "Q4_K_M",
            "title": "轻量版 Q4_K_M（低显存 / 核显 / CPU 友好）",
            "vram_hint": "适配 4–6 GB 显存、AMD Vulkan 或纯 CPU",
            "min_vram_mb": 0,
            "file": {
                "path": "ib_s258_Q4_K_M.gguf",
                "local_rel": "gguf/ib_s258_Q4_K_M.gguf",
                "size_bytes": 1285206688,
                "sha256": "",
            },
        },
    },
    "loras": [
        {"id": "decision_5p_patch_v2", "path": "loras/decision_5p_patch_v2.gguf", "local_rel": "gguf/loras/decision_5p_patch_v2.gguf", "size_bytes": 21837376, "sha256": ""},
        {"id": "speech_silverwolf", "path": "loras/speech_silverwolf.gguf", "local_rel": "gguf/loras/speech_silverwolf.gguf", "size_bytes": 21837344, "sha256": ""},
        {"id": "speech_sparkle", "path": "loras/speech_sparkle.gguf", "local_rel": "gguf/loras/speech_sparkle.gguf", "size_bytes": 21837344, "sha256": ""},
        {"id": "speech_march7th", "path": "loras/speech_march7th.gguf", "local_rel": "gguf/loras/speech_march7th.gguf", "size_bytes": 21837344, "sha256": ""},
        {"id": "speech_aventurine", "path": "loras/speech_aventurine.gguf", "local_rel": "gguf/loras/speech_aventurine.gguf", "size_bytes": 21837344, "sha256": ""},
        {"id": "speech_firefly", "path": "loras/speech_firefly.gguf", "local_rel": "gguf/loras/speech_firefly.gguf", "size_bytes": 21837344, "sha256": ""},
        {"id": "speech_kafka", "path": "loras/speech_kafka.gguf", "local_rel": "gguf/loras/speech_kafka.gguf", "size_bytes": 21837344, "sha256": ""},
        {"id": "speech_jingyuan", "path": "loras/speech_jingyuan.gguf", "local_rel": "gguf/loras/speech_jingyuan.gguf", "size_bytes": 21837344, "sha256": ""},
    ],
}


def _is_placeholder_repo(repo: str) -> bool:
    r = (repo or "").strip()
    return (not r) or ("YOUR_" in r.upper()) or ("PLACEHOLDER" in r.upper())


def _safe_http_url(url: str) -> bool:
    try:
        p = urllib.parse.urlparse(url.strip())
        return p.scheme in ("http", "https") and bool(p.netloc)
    except Exception:
        return False


def _fmt_gb(num_bytes: int) -> float:
    return round(num_bytes / (1024 ** 3), 2)


class ModelManager:
    """Manages local LLM GGUF weights, hardware detection, resumable downloads, and Scheme-A open TTS slots."""

    def __init__(
        self,
        project_dir: Path,
        models_dir: Path | None = None,
        voices_dir: Path | None = None,
        llama_url: str = "http://127.0.0.1:8890",
        initial_tts_url: str = "",
        on_llm_attached: Callable[[str, str], None] | None = None,
        on_tts_changed: Callable[[str], None] | None = None,
    ) -> None:
        self.project_dir = Path(project_dir).resolve()
        self.user_data_dir = self.project_dir / "user_data"
        self.user_data_dir.mkdir(parents=True, exist_ok=True)
        self.config_path = self.user_data_dir / "runtime_config.json"
        self.manifest_path = self.project_dir / "model_manifest.json"

        env_models = os.environ.get("HSR_SGS_MODELS_DIR", "").strip()
        self.models_dir = Path(models_dir or env_models or (self.project_dir / "models")).resolve()
        env_voices = os.environ.get("HSR_SGS_VOICES_DIR", "").strip()
        self.voices_dir = Path(voices_dir or env_voices or (self.project_dir / "voices")).resolve()

        self.llama_url = (llama_url or "http://127.0.0.1:8890").rstrip("/")
        self.on_llm_attached = on_llm_attached
        self.on_tts_changed = on_tts_changed

        self._lock = threading.Lock()
        self._hw_cache: tuple[float, dict[str, Any]] = (0.0, {})
        self._llama_proc: subprocess.Popen[Any] | None = None

        # Dev-only preview toggles to test uninitialized gates on a populated server without deleting real weights
        self.dev_simulate_missing_llm: bool = False
        self.dev_simulate_missing_tts: bool = False

        # Active download job state
        self._dl_cancel = threading.Event()
        self._dl_thread: threading.Thread | None = None
        self._dl_state: dict[str, Any] = {
            "active": False,
            "kind": "",  # "llm" | "voice_manifest"
            "status": "idle",  # idle | downloading | verifying | launching | completed | cancelled | error
            "quant": "Q8_0",
            "mirror_used": "",
            "current_file": "",
            "file_index": 0,
            "total_files": 0,
            "bytes_done": 0,
            "bytes_total": 0,
            "overall_pct": 0.0,
            "speed_mbps": 0.0,
            "eta_sec": None,
            "message": "",
            "error": "",
            "updated_at": 0.0,
        }

        self.config = self._load_config(initial_tts_url=initial_tts_url)
        self.manifest = self._load_manifest()
        atexit.register(self.stop_local_llama)

    def stop_local_llama(self) -> None:
        proc = self._llama_proc
        if proc is not None and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=4)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        self._llama_proc = None

    def detect_llama_runtime_spec(self) -> dict[str, Any] | None:
        rt = self.manifest.get("llama_runtime") or DEFAULT_LLM_MANIFEST.get("llama_runtime", {})
        plats = rt.get("platforms", {})
        sys_name = platform.system().lower()
        arch = platform.machine().lower()
        is_arm = ("arm" in arch) or ("aarch64" in arch)
        if sys_name == "windows":
            key = "windows_arm64" if is_arm else "windows_x64"
        elif sys_name == "darwin":
            key = "macos_arm64"
        else:
            key = "linux_x64"
        spec = plats.get(key)
        if not spec:
            return None
        return {
            "platform_key": key,
            "tag": rt.get("tag", "b13721"),
            "github_base": rt.get("github_base", "https://github.com/ggml-org/llama.cpp/releases/download/b13721").rstrip("/"),
            "mirror_prefixes_cn": list(rt.get("mirror_prefixes_cn") or ["https://ghfast.top/", "https://gh-proxy.com/", ""]),
            "mirror_prefixes_global": list(rt.get("mirror_prefixes_global") or ["", "https://ghfast.top/", "https://gh-proxy.com/"]),
            **spec,
        }

    def _extract_llama_archive(self, archive_path: Path, bin_dir: Path) -> Path:
        """Safely extract official llama.cpp release archive (.zip / .tar.gz) flat into `models/bin/`."""
        bin_dir.mkdir(parents=True, exist_ok=True)
        exe_name = "llama-server.exe" if platform.system() == "Windows" else "llama-server"
        tmp_extract = bin_dir.parent / f".extract_llama_{int(time.time())}"
        if tmp_extract.exists():
            shutil.rmtree(tmp_extract, ignore_errors=True)
        tmp_extract.mkdir(parents=True, exist_ok=True)
        try:
            name_low = archive_path.name.lower()
            if name_low.endswith(".zip"):
                with zipfile.ZipFile(archive_path, "r") as zf:
                    for info in zf.infolist():
                        if info.is_dir():
                            continue
                        rel = Path(info.filename)
                        if rel.is_absolute() or ".." in rel.parts:
                            continue
                        target = (tmp_extract / rel).resolve()
                        if not str(target).startswith(str(tmp_extract.resolve())):
                            continue
                        target.parent.mkdir(parents=True, exist_ok=True)
                        with zf.open(info, "r") as src_f, open(target, "wb") as dst_f:
                            shutil.copyfileobj(src_f, dst_f)
            elif name_low.endswith((".tar.gz", ".tgz")):
                with tarfile.open(archive_path, "r:gz") as tf:
                    for member in tf.getmembers():
                        if not member.isfile():
                            continue
                        rel = Path(member.name)
                        if rel.is_absolute() or ".." in rel.parts:
                            continue
                        target = (tmp_extract / rel).resolve()
                        if not str(target).startswith(str(tmp_extract.resolve())):
                            continue
                        target.parent.mkdir(parents=True, exist_ok=True)
                        src_f = tf.extractfile(member)
                        if src_f is not None:
                            with src_f, open(target, "wb") as dst_f:
                                shutil.copyfileobj(src_f, dst_f)
            else:
                raise ValueError(f"不支持的压缩包格式：{archive_path.name}")

            # Locate the directory inside tmp_extract that contains llama-server[.exe] and copy all sibling binaries/libs
            found_exe = next((p for p in tmp_extract.rglob(exe_name) if p.is_file()), None)
            if found_exe is None:
                raise RuntimeError(f"压缩包内未找到 {exe_name}")
            src_bin_dir = found_exe.parent
            for item in src_bin_dir.iterdir():
                if item.is_file():
                    dst_item = bin_dir / item.name
                    shutil.copy2(item, dst_item)
                    if platform.system() != "Windows" and (item.name == exe_name or ".so" in item.name or item.suffix == ".dylib"):
                        try:
                            dst_item.chmod(dst_item.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
                        except Exception:
                            pass
            final_exe = bin_dir / exe_name
            if not final_exe.exists():
                raise RuntimeError(f"解压后未找到 {final_exe}")
            return final_exe
        finally:
            shutil.rmtree(tmp_extract, ignore_errors=True)
            archive_path.unlink(missing_ok=True)

    def _load_config(self, initial_tts_url: str = "") -> dict[str, Any]:
        default_cfg: dict[str, Any] = {
            "selected_quant": "Q8_0",
            "preferred_mirror": "auto",
            "custom_llm_base_url": "",
            "tts_mode": "external_api" if initial_tts_url else "off",
            "tts_api_url": (initial_tts_url or "").rstrip("/"),
            "tts_voices_dir": str(self.voices_dir),
            "tts_manifest_url": "",
        }
        if self.config_path.exists():
            try:
                saved = json.loads(self.config_path.read_text(encoding="utf-8"))
                if isinstance(saved, dict):
                    default_cfg.update(saved)
            except Exception:
                pass
        # Explicit CLI --tts-url takes priority on startup if user hasn't turned it off explicitly
        if initial_tts_url and not default_cfg.get("tts_api_url"):
            default_cfg["tts_api_url"] = initial_tts_url.rstrip("/")
            default_cfg["tts_mode"] = "external_api"
        return default_cfg

    def _save_config(self) -> None:
        try:
            self.config_path.write_text(
                json.dumps(self.config, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
        except Exception:
            pass

    def _load_manifest(self) -> dict[str, Any]:
        if self.manifest_path.exists():
            try:
                data = json.loads(self.manifest_path.read_text(encoding="utf-8"))
                if isinstance(data, dict) and "quant_tiers" in data and "loras" in data:
                    return data
            except Exception:
                pass
        return json.loads(json.dumps(DEFAULT_LLM_MANIFEST))

    # ------------------------------------------------------------------
    # Hardware Detection
    # ------------------------------------------------------------------
    def detect_hardware(self, force: bool = False) -> dict[str, Any]:
        now = time.time()
        if (not force) and self._hw_cache[1] and (now - self._hw_cache[0] < 60):
            return dict(self._hw_cache[1])

        gpu_name = ""
        vram_total_mb = 0
        vram_free_mb = 0
        cuda_available = False
        try:
            out = subprocess.check_output(
                ["nvidia-smi", "--query-gpu=name,memory.total,memory.free", "--format=csv,noheader,nounits"],
                stderr=subprocess.DEVNULL,
                timeout=3,
                text=True,
            ).strip()
            if out:
                first_line = out.splitlines()[0]
                parts = [p.strip() for p in first_line.split(",")]
                if len(parts) >= 3:
                    gpu_name = parts[0]
                    vram_total_mb = int(float(parts[1]))
                    vram_free_mb = int(float(parts[2]))
                    cuda_available = True
        except Exception:
            pass

        disk_target = self.models_dir if self.models_dir.exists() else self.project_dir
        try:
            usage = shutil.disk_usage(str(disk_target))
            disk_free_gb = _fmt_gb(usage.free)
        except Exception:
            disk_free_gb = 0.0

        if vram_total_mb >= 6000:
            rec_quant = "Q8_0"
            rec_reason = f"检测到 {gpu_name}（{round(vram_total_mb / 1024, 1)} GB 显存），推荐 Q8_0（台词与决策零损）"
        elif vram_total_mb >= 3500:
            rec_quant = "Q4_K_M"
            rec_reason = f"检测到 {gpu_name}（{round(vram_total_mb / 1024, 1)} GB 显存），推荐轻量版 Q4_K_M 避免爆显存"
        else:
            rec_quant = "Q4_K_M"
            rec_reason = "未检测到 NVIDIA 独立显卡，推荐轻量版 Q4_K_M（支持 Vulkan / 纯 CPU 运行）"

        hw = {
            "os": platform.system(),
            "arch": platform.machine(),
            "cpu_count": os.cpu_count() or 4,
            "gpu_name": gpu_name or "未检测到 NVIDIA GPU",
            "cuda_available": cuda_available,
            "vram_total_mb": vram_total_mb,
            "vram_free_mb": vram_free_mb,
            "disk_free_gb": disk_free_gb,
            "recommended_quant": rec_quant,
            "recommended_reason": rec_reason,
        }
        self._hw_cache = (now, hw)
        return dict(hw)

    # ------------------------------------------------------------------
    # LLM Local File & Service Inspection
    # ------------------------------------------------------------------
    def _candidate_gguf_roots(self) -> list[Path]:
        roots: list[Path] = [self.models_dir / "gguf", self.models_dir]
        return roots

    def _find_local_file(self, rel_under_gguf: str) -> Path | None:
        rel_clean = rel_under_gguf.removeprefix("gguf/")
        for root in self._candidate_gguf_roots():
            cand = root / rel_clean
            if cand.exists() and cand.is_file() and cand.stat().st_size > 1024:
                return cand
        return None

    def find_llama_server_binary(self) -> Path | None:
        exe_name = "llama-server.exe" if platform.system() == "Windows" else "llama-server"
        cands = [
            self.models_dir / "bin" / exe_name,
            self.project_dir / "bin" / exe_name,
            self.project_dir / exe_name,
        ]
        for c in cands:
            if c.exists() and c.is_file():
                return c
        which = shutil.which(exe_name)
        return Path(which) if which else None

    def probe_llama_health(self, timeout: float = 1.5) -> bool:
        try:
            with urllib.request.urlopen(f"{self.llama_url}/health", timeout=timeout) as r:
                txt = r.read().decode("utf-8", errors="ignore")
                return r.status == 200 and ('"ok"' in txt or "ok" in txt.lower())
        except Exception:
            return False

    def inspect_llm_files(self) -> dict[str, Any]:
        tiers_status: dict[str, Any] = {}
        available_quants: list[str] = []
        lora_list = self.manifest.get("loras", [])
        lora_total_bytes = sum(int(x.get("size_bytes", 0)) for x in lora_list)
        present_loras = []
        missing_loras = []
        for lr in lora_list:
            fp = self._find_local_file(lr["local_rel"])
            if fp is not None:
                present_loras.append(lr["id"])
            else:
                missing_loras.append(lr["id"])

        for qid, tier in self.manifest.get("quant_tiers", {}).items():
            finfo = tier["file"]
            fp = self._find_local_file(finfo["local_rel"])
            installed = fp is not None
            if installed:
                available_quants.append(qid)
            total_pkg_bytes = int(finfo.get("size_bytes", 0)) + lora_total_bytes
            tiers_status[qid] = {
                "id": qid,
                "title": tier.get("title", qid),
                "vram_hint": tier.get("vram_hint", ""),
                "min_vram_mb": int(tier.get("min_vram_mb", 0)),
                "base_size_bytes": int(finfo.get("size_bytes", 0)),
                "total_size_bytes": total_pkg_bytes,
                "total_size_gb": _fmt_gb(total_pkg_bytes),
                "installed": installed,
                "local_path": str(fp) if fp else "",
            }

        mirrors = self.manifest.get("mirrors", {})
        repo_configured = any(not _is_placeholder_repo(m.get("repo", "")) for m in mirrors.values())
        if _safe_http_url(self.config.get("custom_llm_base_url", "")):
            repo_configured = True

        llama_bin = self.find_llama_server_binary()
        rt_spec = self.detect_llama_runtime_spec()
        all_loras_present = len(missing_loras) == 0 and len(lora_list) > 0
        files_ready = bool(available_quants) and all_loras_present
        return {
            "tiers": tiers_status,
            "available_quants": available_quants,
            "loras_present": present_loras,
            "loras_missing": missing_loras,
            "loras_total": len(lora_list),
            "loras_size_mb": round(lora_total_bytes / (1024 * 1024)),
            "files_ready": files_ready,
            "llama_binary_found": llama_bin is not None,
            "llama_binary_path": str(llama_bin) if llama_bin else "",
            "llama_runtime_tag": rt_spec["tag"] if rt_spec else "",
            "llama_runtime_label": rt_spec["label"] if rt_spec else "",
            "llama_runtime_size_mb": round(int(rt_spec.get("size_bytes", 0)) / (1024 * 1024)) if rt_spec else 0,
            "mirrors": {
                k: {
                    "label": v.get("label", k),
                    "configured": not _is_placeholder_repo(v.get("repo", "")),
                    "repo": v.get("repo", ""),
                }
                for k, v in mirrors.items()
            },
            "repo_configured": repo_configured,
        }

    # ------------------------------------------------------------------
    # Scheme A Open TTS Slot Manager
    # ------------------------------------------------------------------
    def probe_tts_endpoint(self, url: str, timeout: float = 2.5) -> dict[str, Any]:
        clean = (url or "").strip().rstrip("/")
        if not _safe_http_url(clean):
            return {"ok": False, "error": "请输入合法的 http:// 或 https:// 本地服务地址"}
        # 1) Try our HSR native `tts_service.py` `/tts/health`
        try:
            with urllib.request.urlopen(f"{clean}/tts/health", timeout=timeout) as r:
                data = json.loads(r.read().decode("utf-8", errors="ignore"))
                if r.status == 200 and data.get("status") == "ok":
                    return {
                        "ok": True,
                        "kind": "hsr_tts_service",
                        "url": clean,
                        "mode": data.get("mode", "v2"),
                        "voices": data.get("voices", []),
                        "detail": f"已连接 HSR 语音服务（{len(data.get('voices', []))} 个角色音色就绪）",
                    }
        except Exception:
            pass
        # 2) Fallback: probe standard community GPT-SoVITS `api_v2.py` endpoint
        for probe_path in ("/", "/control"):
            try:
                req = urllib.request.Request(f"{clean}{probe_path}", method="GET")
                with urllib.request.urlopen(req, timeout=timeout) as r:
                    return {
                        "ok": True,
                        "kind": "gpt_sovits_api_v2",
                        "url": clean,
                        "voices": [],
                        "detail": "检测到标准 GPT-SoVITS api_v2 服务在线",
                    }
            except urllib.error.HTTPError as he:
                # 400/404/405/422 from FastAPI/uvicorn proves GPT-SoVITS api_v2 is listening!
                if he.code in (400, 404, 405, 422):
                    return {
                        "ok": True,
                        "kind": "gpt_sovits_api_v2",
                        "url": clean,
                        "voices": [],
                        "detail": "检测到本地 GPT-SoVITS API 服务在线（api_v2）",
                    }
            except Exception:
                continue
        return {"ok": False, "error": f"无法连接到 {clean}，请确认本地 GPT-SoVITS 服务已启动"}

    def scan_local_voices(self, voices_dir_override: str | None = None) -> dict[str, Any]:
        target_dir = Path(voices_dir_override or self.config.get("tts_voices_dir") or self.voices_dir).expanduser()
        slots: list[dict[str, Any]] = []
        ready_count = 0
        manifest_entries: dict[str, Any] = {}
        mf = target_dir / "manifest.json"
        if mf.exists() and mf.is_file():
            try:
                raw = json.loads(mf.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    manifest_entries = raw
            except Exception:
                pass

        for slot in HERO_VOICE_SLOTS:
            hid = slot["hero_id"]
            hdir = target_dir / hid
            ckpts: list[str] = []
            pths: list[str] = []
            refs: list[str] = []
            if hdir.exists() and hdir.is_dir():
                for f in hdir.iterdir():
                    if not f.is_file():
                        continue
                    ext = f.suffix.lower()
                    if ext == ".ckpt":
                        ckpts.append(f.name)
                    elif ext == ".pth":
                        pths.append(f.name)
                    elif ext in (".wav", ".mp3", ".flac", ".ogg"):
                        refs.append(f.name)
            has_manifest_entry = hid in manifest_entries
            # A slot counts as configured if it has either (ref audio + model weights) or a manifest entry
            configured = bool(refs and (ckpts or pths)) or has_manifest_entry
            if configured:
                ready_count += 1
            slots.append({
                "hero_id": hid,
                "name": slot["name"],
                "configured": configured,
                "ckpt_count": len(ckpts),
                "pth_count": len(pths),
                "ref_count": len(refs),
                "has_manifest": has_manifest_entry,
            })

        return {
            "voices_dir": str(target_dir),
            "exists": target_dir.exists(),
            "ready_count": ready_count,
            "total_slots": len(HERO_VOICE_SLOTS),
            "slots": slots,
        }

    # ------------------------------------------------------------------
    # Unified Status Snapshot (for UI & Match Gate)
    # ------------------------------------------------------------------
    def get_status(self, live_engine_ready: bool, live_tts_url: str = "") -> dict[str, Any]:
        hw = self.detect_hardware()
        llm_files = self.inspect_llm_files()
        llama_alive = self.probe_llama_health() if not self.dev_simulate_missing_llm else False
        eff_llm_ready = (not self.dev_simulate_missing_llm) and bool(live_engine_ready or llama_alive)

        eff_tts_url = "" if self.dev_simulate_missing_tts else (live_tts_url or self.config.get("tts_api_url", "")).rstrip("/")
        tts_probe = {"ok": False, "voices": [], "detail": "未配置本地语音扩展（默认静音文字气泡 + 游戏音效）"}
        if eff_tts_url and self.config.get("tts_mode", "off") != "off":
            tts_probe = self.probe_tts_endpoint(eff_tts_url, timeout=1.5)
        elif live_tts_url and (not self.dev_simulate_missing_tts):
            tts_probe = self.probe_tts_endpoint(live_tts_url, timeout=1.5)

        local_voices = self.scan_local_voices()
        if tts_probe.get("ok") and tts_probe.get("voices"):
            # Reflect live connected service's loaded voices onto the 7-slot display (including dual-mode prefixes like firefly_normal / firefly_sam)
            live_vset = set(tts_probe["voices"])
            for s in local_voices["slots"]:
                hid = s["hero_id"]
                if (hid in live_vset) or any(v.startswith(hid + "_") for v in live_vset):
                    s["configured"] = True
            local_voices["ready_count"] = sum(1 for s in local_voices["slots"] if s["configured"])

        tts_ready = (not self.dev_simulate_missing_tts) and bool(tts_probe.get("ok"))
        with self._lock:
            dl_snap = dict(self._dl_state)

        return {
            "hardware": hw,
            "llm": {
                "ready": eff_llm_ready,
                "service_alive": llama_alive,
                "files_ready": False if self.dev_simulate_missing_llm else llm_files["files_ready"],
                "selected_quant": self.config.get("selected_quant") or hw["recommended_quant"],
                "preferred_mirror": self.config.get("preferred_mirror", "auto"),
                "custom_llm_base_url": self.config.get("custom_llm_base_url", ""),
                "llama_url": self.llama_url,
                "models_dir": str(self.models_dir),
                **llm_files,
            },
            "tts": {
                "ready": tts_ready,
                "scheme": "open_slot_a",
                "mode": "off" if self.dev_simulate_missing_tts else (self.config.get("tts_mode") or ("external_api" if tts_ready else "off")),
                "api_url": "" if self.dev_simulate_missing_tts else eff_tts_url,
                "probe": tts_probe,
                "local_voices": local_voices,
                "manifest_url": self.config.get("tts_manifest_url", ""),
            },
            "download": dl_snap,
            "dev_simulate": {
                "missing_llm": self.dev_simulate_missing_llm,
                "missing_tts": self.dev_simulate_missing_tts,
            },
        }

    # ------------------------------------------------------------------
    # Resumable Multi-Mirror Downloader (LLM + User-Supplied Voice Manifest)
    # ------------------------------------------------------------------
    def _build_llm_download_plan(self, quant: str, mirror: str, custom_base_url: str = "") -> tuple[list[dict[str, Any]], str]:
        tiers = self.manifest.get("quant_tiers", {})
        if quant not in tiers:
            raise ValueError(f"不支持的量化档位：{quant}")
        entries = [tiers[quant]["file"]] + list(self.manifest.get("loras", []))

        custom_clean = (custom_base_url or "").strip().rstrip("/")
        mirrors_cfg = self.manifest.get("mirrors", {})
        if custom_clean:
            if not _safe_http_url(custom_clean):
                raise ValueError("自定义下载镜像地址必须是合法的 http:// 或 https:// URL")
            mirror_chain = [("custom", f"{custom_clean}/{{path}}")]
        else:
            order = ["modelscope", "hf_mirror", "huggingface"] if mirror == "auto" else [mirror, "modelscope", "hf_mirror", "huggingface"]
            seen: set[str] = set()
            mirror_chain = []
            for mkey in order:
                if mkey in seen or mkey not in mirrors_cfg:
                    continue
                seen.add(mkey)
                m = mirrors_cfg[mkey]
                if not _is_placeholder_repo(m.get("repo", "")):
                    tmpl = m["url_template"].replace("{repo}", m["repo"])
                    mirror_chain.append((mkey, tmpl))

        if not mirror_chain:
            raise ValueError(
                "model_manifest.json 中的 ModelScope / Hugging Face 仓库地址尚未填入实际仓库 ID，"
                "请先在 model_manifest.json 配置仓库地址，或在下方填写自定义直链镜像前缀。"
            )

        plan: list[dict[str, Any]] = []
        # Auto-prepend official llama.cpp prebuilt binary archive if llama-server is not installed yet!
        if self.find_llama_server_binary() is None:
            rt_spec = self.detect_llama_runtime_spec()
            if rt_spec is not None:
                raw_url = f"{rt_spec['github_base']}/{rt_spec['asset']}"
                prefixes = rt_spec["mirror_prefixes_global"] if mirror == "huggingface" else rt_spec["mirror_prefixes_cn"]
                rt_urls: list[tuple[str, str]] = []
                for pref in prefixes:
                    if pref:
                        label = f"github_mirror({urllib.parse.urlparse(pref).netloc})"
                        rt_urls.append((label, f"{pref.rstrip('/')}/{raw_url}"))
                    else:
                        rt_urls.append(("github_official", raw_url))
                plan.append({
                    "name": rt_spec["asset"],
                    "dest": self.models_dir / "bin" / rt_spec["asset"],
                    "size_bytes": int(rt_spec.get("size_bytes", 0)),
                    "sha256": "",
                    "urls": rt_urls,
                    "extract_to_bin": True,
                })

        for item in entries:
            dest = self.models_dir / item["local_rel"]
            urls = []
            for mk, tmpl in mirror_chain:
                safe_p = urllib.parse.quote(item["path"], safe=("" if "?" in tmpl else "/"))
                urls.append((mk, tmpl.format(path=safe_p)))
            plan.append({
                "name": Path(item["path"]).name,
                "dest": dest,
                "size_bytes": int(item.get("size_bytes", 0)),
                "sha256": str(item.get("sha256", "") or "").lower(),
                "urls": urls,
            })
        return plan, mirror_chain[0][0]

    def start_llm_download(self, quant: str, mirror: str = "auto", custom_base_url: str = "") -> dict[str, Any]:
        with self._lock:
            if self._dl_state["active"]:
                raise RuntimeError("已有下载任务正在进行，请先等待完成或暂停取消。")
            plan, primary_mirror = self._build_llm_download_plan(quant, mirror, custom_base_url)
            self.config["selected_quant"] = quant
            self.config["preferred_mirror"] = mirror
            if custom_base_url is not None:
                self.config["custom_llm_base_url"] = custom_base_url.strip()
            self._save_config()

            total_bytes = sum(p["size_bytes"] for p in plan)
            self._dl_cancel.clear()
            self._dl_state.update({
                "active": True,
                "kind": "llm",
                "status": "downloading",
                "quant": quant,
                "mirror_used": primary_mirror,
                "current_file": plan[0]["name"] if plan else "",
                "file_index": 0,
                "total_files": len(plan),
                "bytes_done": 0,
                "bytes_total": total_bytes,
                "overall_pct": 0.0,
                "speed_mbps": 0.0,
                "eta_sec": None,
                "message": f"准备下载 {quant} 模型包（共 {len(plan)} 个文件）...",
                "error": "",
                "updated_at": time.time(),
            })

            t = threading.Thread(target=self._run_download_worker, args=(plan, "llm", quant), daemon=True)
            self._dl_thread = t
            t.start()
            return dict(self._dl_state)

    def start_voice_manifest_import(self, manifest_url: str, voices_dir_override: str | None = None) -> dict[str, Any]:
        """Download user-supplied external voice manifest (Scheme A: strictly user-provided, zero hardcoded links)."""
        clean_url = (manifest_url or "").strip()
        if not _safe_http_url(clean_url):
            raise ValueError("请输入合法的第三方语音清单链接（http:// 或 https:// 开头）")
        with self._lock:
            if self._dl_state["active"]:
                raise RuntimeError("已有下载任务正在进行，请先等待完成或暂停取消。")
        # Fetch and strictly validate schema before launching download thread
        req = urllib.request.Request(clean_url, headers={"User-Agent": "HSR-SGS-ModelHub/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=12) as r:
                raw_bytes = r.read(2 * 1024 * 1024)
            doc = json.loads(raw_bytes.decode("utf-8"))
        except Exception as e:
            raise ValueError(f"无法读取或解析语音清单 JSON：{e}")

        if not isinstance(doc, dict) or not isinstance(doc.get("voices"), dict):
            raise ValueError("清单格式无效：根节点必须包含 voices 对象（可参考 voices_manifest.example.json）")

        target_root = Path(voices_dir_override or self.config.get("tts_voices_dir") or self.voices_dir).expanduser().resolve()
        plan: list[dict[str, Any]] = []
        for hid, entry in doc["voices"].items():
            if hid not in VALID_VOICE_HERO_IDS or not isinstance(entry, dict):
                continue
            files = entry.get("files") if isinstance(entry.get("files"), list) else []
            for fobj in files:
                if not isinstance(fobj, dict):
                    continue
                fname = Path(str(fobj.get("filename") or "")).name
                furl = str(fobj.get("url") or "").strip()
                if (not fname) or (Path(fname).suffix.lower() not in ALLOWED_VOICE_EXTS) or (not _safe_http_url(furl)):
                    continue
                plan.append({
                    "name": f"{hid}/{fname}",
                    "dest": target_root / hid / fname,
                    "size_bytes": int(fobj.get("size_bytes") or 0),
                    "sha256": str(fobj.get("sha256") or "").lower(),
                    "urls": [("user_manifest", furl)],
                })
        if not plan:
            raise ValueError("清单中未找到任何符合安全规范的角色语音文件项。")

        with self._lock:
            self.config["tts_manifest_url"] = clean_url
            self.config["tts_voices_dir"] = str(target_root)
            self._save_config()
            self._dl_cancel.clear()
            self._dl_state.update({
                "active": True,
                "kind": "voice_manifest",
                "status": "downloading",
                "quant": "",
                "mirror_used": "user_manifest",
                "current_file": plan[0]["name"],
                "file_index": 0,
                "total_files": len(plan),
                "bytes_done": 0,
                "bytes_total": sum(p["size_bytes"] for p in plan),
                "overall_pct": 0.0,
                "speed_mbps": 0.0,
                "eta_sec": None,
                "message": f"正在从用户指定清单导入 {len(plan)} 个本地语音文件...",
                "error": "",
                "updated_at": time.time(),
            })
            t = threading.Thread(target=self._run_download_worker, args=(plan, "voice_manifest", ""), daemon=True)
            self._dl_thread = t
            t.start()
            return dict(self._dl_state)

    def cancel_download(self) -> dict[str, Any]:
        self._dl_cancel.set()
        with self._lock:
            if self._dl_state["active"]:
                self._dl_state["message"] = "正在暂停并保存断点（.part 文件已保留，下次可续传）..."
            return dict(self._dl_state)

    def _run_download_worker(self, plan: list[dict[str, Any]], kind: str, quant: str) -> None:
        completed_bytes = 0
        t_start = time.monotonic()
        try:
            for idx, item in enumerate(plan):
                if self._dl_cancel.is_set():
                    self._set_dl(active=False, status="cancelled", message="已暂停下载（断点已保留，可随时续传）")
                    return
                dest: Path = item["dest"]
                dest.parent.mkdir(parents=True, exist_ok=True)
                expected_size = int(item.get("size_bytes", 0))
                if dest.exists() and (expected_size <= 0 or dest.stat().st_size == expected_size):
                    completed_bytes += dest.stat().st_size
                    self._update_progress(idx + 1, len(plan), item["name"], completed_bytes, t_start, "已存在，跳过")
                    continue

                part_path = dest.with_suffix(dest.suffix + ".part")
                last_err = ""
                downloaded_ok = False
                for mirror_key, url in item["urls"]:
                    if self._dl_cancel.is_set():
                        self._set_dl(active=False, status="cancelled", message="已暂停下载（断点已保留，可随时续传）")
                        return
                    try:
                        existing = part_path.stat().st_size if part_path.exists() else 0
                        headers = {"User-Agent": "HSR-SGS-ModelHub/1.0"}
                        if existing > 0:
                            headers["Range"] = f"bytes={existing}-"
                        req = urllib.request.Request(url, headers=headers)
                        self._set_dl(mirror_used=mirror_key, current_file=item["name"], file_index=idx + 1, message=f"正在下载 {item['name']}（{mirror_key}）...")
                        with urllib.request.urlopen(req, timeout=25) as resp:
                            status_code = getattr(resp, "status", 200)
                            mode = "ab" if (existing > 0 and status_code == 206) else "wb"
                            file_done = existing if mode == "ab" else 0
                            with open(part_path, mode) as fp:
                                last_ui = time.monotonic()
                                while True:
                                    if self._dl_cancel.is_set():
                                        self._set_dl(active=False, status="cancelled", message="已暂停下载（断点已保留，可随时续传）")
                                        return
                                    chunk = resp.read(256 * 1024)
                                    if not chunk:
                                        break
                                    fp.write(chunk)
                                    file_done += len(chunk)
                                    now_m = time.monotonic()
                                    if now_m - last_ui >= 0.25:
                                        self._update_progress(idx + 1, len(plan), item["name"], completed_bytes + file_done, t_start, f"正在下载 {item['name']}（{mirror_key}）")
                                        last_ui = now_m
                        # Optional SHA-256 verification
                        if item.get("sha256"):
                            self._set_dl(status="verifying", message=f"正在校验 {item['name']} SHA-256...")
                            h = hashlib.sha256()
                            with open(part_path, "rb") as fp:
                                for blk in iter(lambda: fp.read(1024 * 1024), b""):
                                    h.update(blk)
                            if h.hexdigest().lower() != item["sha256"]:
                                part_path.unlink(missing_ok=True)
                                raise ValueError(f"{item['name']} SHA-256 校验失败，已清理损坏缓存")
                        os.replace(part_path, dest)
                        completed_bytes += dest.stat().st_size
                        if item.get("extract_to_bin"):
                            self._set_dl(status="verifying", message=f"正在解压本地推理引擎 {item['name']} ...")
                            self._extract_llama_archive(dest, self.models_dir / "bin")
                        self._update_progress(idx + 1, len(plan), item["name"], completed_bytes, t_start, f"完成 {item['name']}")
                        downloaded_ok = True
                        break
                    except Exception as e:
                        last_err = f"[{mirror_key}] {e}"
                        continue

                if not downloaded_ok:
                    self._set_dl(active=False, status="error", error=f"下载 {item['name']} 失败：{last_err}", message="下载失败，断点已保留可重试")
                    return

            if kind == "llm":
                self._set_dl(status="launching", message="模型下载完成，正在自动启动本地 AI 引擎...")
                ok, msg = self.launch_local_llama(quant=quant)
                if ok:
                    self._set_dl(active=False, status="completed", overall_pct=100.0, message=f"本地 AI 模型（{quant}）已就绪，可以开始对局！")
                else:
                    self._set_dl(active=False, status="completed", overall_pct=100.0, message=f"模型文件已下载完成；{msg}")
            else:
                self._set_dl(active=False, status="completed", overall_pct=100.0, message="本地语音文件导入完成，请连接本地 GPT-SoVITS 服务启用角色语音！")
        except Exception as e:
            self._set_dl(active=False, status="error", error=str(e), message=f"任务异常：{e}")

    def _set_dl(self, **kwargs: Any) -> None:
        with self._lock:
            self._dl_state.update(kwargs)
            self._dl_state["updated_at"] = time.time()

    def _update_progress(self, fidx: int, ftotal: int, fname: str, bytes_done: int, t_start: float, msg: str) -> None:
        elapsed = max(0.2, time.monotonic() - t_start)
        speed_bps = bytes_done / elapsed
        with self._lock:
            total = max(int(self._dl_state.get("bytes_total") or 0), bytes_done)
            pct = round((bytes_done / total) * 100.0, 1) if total > 0 else 0.0
            rem = max(0, total - bytes_done)
            eta = int(rem / speed_bps) if speed_bps > 1024 else None
            self._dl_state.update({
                "status": "downloading",
                "file_index": fidx,
                "total_files": ftotal,
                "current_file": fname,
                "bytes_done": bytes_done,
                "bytes_total": total,
                "overall_pct": min(99.9, pct),
                "speed_mbps": round(speed_bps / (1024 * 1024), 2),
                "eta_sec": eta,
                "message": msg,
                "updated_at": time.time(),
            })

    # ------------------------------------------------------------------
    # Auto-Launch & Hot-Attach Local `llama-server`
    # ------------------------------------------------------------------
    def launch_local_llama(self, quant: str | None = None) -> tuple[bool, str]:
        if self.probe_llama_health():
            if self.on_llm_attached:
                self.on_llm_attached(self.llama_url, f"ib_s258 ({quant or self.config.get('selected_quant', 'Q8_0')})")
            return True, "本地 llama-server 已在运行并成功挂载"

        q = quant or self.config.get("selected_quant") or "Q8_0"
        tiers = self.manifest.get("quant_tiers", {})
        if q not in tiers:
            q = "Q8_0"
        base_fp = self._find_local_file(tiers[q]["file"]["local_rel"])
        if base_fp is None:
            # Try any installed quant tier
            for alt_q, alt_tier in tiers.items():
                cand = self._find_local_file(alt_tier["file"]["local_rel"])
                if cand is not None:
                    base_fp = cand
                    q = alt_q
                    break
        if base_fp is None:
            return False, "未找到本地底座 GGUF 文件，请先下载 LLM 模型包"

        lora_paths: list[str] = []
        for lr in self.manifest.get("loras", []):
            lfp = self._find_local_file(lr["local_rel"])
            if lfp is not None:
                lora_paths.append(str(lfp))

        bin_fp = self.find_llama_server_binary()
        if bin_fp is None:
            return False, "未检测到 llama-server 推理引擎，请点击「一键下载」自动拉取预编译推理引擎"

        parsed = urllib.parse.urlparse(self.llama_url)
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or 8890
        is_cpu_only_bin = ("-cpu-" in str(bin_fp).lower())
        ngl_attempts = ["0"] if is_cpu_only_bin else ["99", "0"]

        env = os.environ.copy()
        if platform.system() == "Linux":
            cur_ld = env.get("LD_LIBRARY_PATH", "")
            env["LD_LIBRARY_PATH"] = f"{bin_fp.parent}:{cur_ld}" if cur_ld else str(bin_fp.parent)
        elif platform.system() == "Darwin":
            cur_dyld = env.get("DYLD_LIBRARY_PATH", "")
            env["DYLD_LIBRARY_PATH"] = f"{bin_fp.parent}:{cur_dyld}" if cur_dyld else str(bin_fp.parent)

        log_fp = self.user_data_dir / "llama_server.log"
        popen_kwargs: dict[str, Any] = {"cwd": str(bin_fp.parent), "env": env}
        if platform.system() == "Windows":
            popen_kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)

        last_err = ""
        for ngl in ngl_attempts:
            self.stop_local_llama()
            cmd = [
                str(bin_fp),
                "-m", str(base_fp),
                "--host", host,
                "--port", str(port),
                "-ngl", ngl,
                "-np", "1",
                "-c", "4096",
                "-ctk", "q8_0",
                "-ctv", "q8_0",
                "--flash-attn", "on",
                "--no-warmup",
                "--lora-init-without-apply",
            ]
            if lora_paths:
                cmd.extend(["--lora", ",".join(lora_paths)])
            try:
                with open(log_fp, "ab") as lf:
                    lf.write(f"\n=== Launching llama-server (ngl={ngl}) ===\n".encode("utf-8"))
                    self._llama_proc = subprocess.Popen(cmd, stdout=lf, stderr=subprocess.STDOUT, **popen_kwargs)
            except Exception as e:
                last_err = f"启动 llama-server 失败：{e}"
                continue

            exited_early = False
            for _ in range(45):
                if self.probe_llama_health(timeout=1.0):
                    mode_tag = "GPU加速" if ngl != "0" else "CPU兼容"
                    label = f"ib_s258-{q} (纯本地·2B+8LoRA·{mode_tag})"
                    if self.on_llm_attached:
                        self.on_llm_attached(self.llama_url, label)
                    return True, f"本地 llama-server（{q} · {mode_tag}）启动成功"
                if self._llama_proc.poll() is not None:
                    last_err = f"llama-server (ngl={ngl}) 提前退出（退出码 {self._llama_proc.returncode}），请查看 {log_fp.name}"
                    exited_early = True
                    break
                time.sleep(1.0)
            if not exited_early:
                return False, "等待 llama-server 就绪超时（45s），请查看日志"
        return False, (last_err or "启动本地 llama-server 失败")

    # ------------------------------------------------------------------
    # Scheme A TTS Settings Actions
    # ------------------------------------------------------------------
    def connect_tts_api(self, url: str) -> dict[str, Any]:
        res = self.probe_tts_endpoint(url)
        if not res.get("ok"):
            return res
        clean = res["url"]
        self.config["tts_mode"] = "external_api"
        self.config["tts_api_url"] = clean
        self.dev_simulate_missing_tts = False
        self._save_config()
        if self.on_tts_changed:
            self.on_tts_changed(clean)
        return res

    def disconnect_tts(self) -> dict[str, Any]:
        self.config["tts_mode"] = "off"
        self._save_config()
        if self.on_tts_changed:
            self.on_tts_changed("")
        return {"ok": True, "mode": "off"}

    def set_local_voices_dir(self, folder: str) -> dict[str, Any]:
        clean = (folder or "").strip()
        if not clean:
            clean = str(self.voices_dir)
        self.config["tts_voices_dir"] = clean
        self._save_config()
        return self.scan_local_voices(clean)
