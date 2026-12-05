"""Keep installer artwork inside the application bundle and tune its Finder window."""

import plistlib
import runpy
import subprocess
import tempfile
from pathlib import Path

from dmgbuild import core
from ds_store import DSStore
from mac_alias import Alias

original_hdiutil = core.hdiutil
mounts = {}
workspace = tempfile.TemporaryDirectory(prefix="mcr-dmg-")
use_explicit_mount = int(subprocess.check_output(
    ["/usr/bin/sw_vers", "-productVersion"], text=True
).split(".")[0]) >= 27


def image_attach(image):
    mount = Path(workspace.name) / "volume"
    mount.mkdir(exist_ok=True)
    attached = plistlib.loads(subprocess.check_output(
        ["/usr/sbin/diskutil", "image", "attach", "--plist", "--noMount", image]
    ))["system-entities"][0]
    root = attached["dev-entry"]
    try:
        found = plistlib.loads(subprocess.check_output(
            ["/usr/sbin/diskutil", "list", "-plist", root]
        ))
        partitions = [
            part["DeviceIdentifier"]
            for disk in found["AllDisksAndPartitions"]
            for part in disk.get("Partitions", [])
            if part["Content"] == "Apple_HFS"
        ]
        if len(partitions) != 1:
            raise RuntimeError("Expected one HFS+ installer partition.")
        device = "/dev/" + partitions[0]
        subprocess.check_output(
            ["/usr/sbin/diskutil", "mount", "nobrowse", "-mountPoint", str(mount), device]
        )
    except BaseException:
        subprocess.run(["/usr/sbin/diskutil", "eject", root], check=False)
        raise
    return {"system-entities": [{"dev-entry": device, "mount-point": str(mount)}]}


def finish_finder_layout(mount):
    applications = list(mount.glob("*.app"))
    if len(applications) != 1:
        raise RuntimeError("Expected one app in the installer.")
    background = applications[0] / "Contents/Resources/installer-background.png"
    if not background.is_file():
        raise RuntimeError("Installer artwork is missing from the app bundle.")
    if not (mount / ".VolumeIcon.icns").is_file():
        raise RuntimeError("Custom Finder volume icon is missing from the installer.")
    with DSStore.open(str(mount / ".DS_Store"), "r+") as store:
        options = store["."]["icvp"]
        # Use the bundled artwork without letting its dimensions set the window size.
        options["backgroundType"] = 2
        options["backgroundImageAlias"] = Alias.for_file(str(background)).to_bytes()
        # Keep Finder's icon grid inside the opening bounds with both labels visible.
        options["gridSpacing"] = 40.0
        options["scrollPositionX"] = options["scrollPositionY"] = 0.0
        store["."]["icvp"] = options
        window = store["."]["bwsp"]
        for key in ("ShowToolbar", "ShowSidebar", "ShowStatusBar", "ShowPathbar", "ShowTabView"):
            window[key] = False
        store["."]["bwsp"] = window
    expected = {applications[0].name, "Applications", ".DS_Store", ".VolumeIcon.icns"}
    if {entry.name for entry in mount.iterdir()} != expected:
        raise RuntimeError("Unexpected files in the installer window.")


def hdiutil(command, *args, **kwargs):
    if command == "attach":
        status, result = (0, image_attach(args[-1])) if use_explicit_mount else original_hdiutil(command, *args, **kwargs)
        for info in result["system-entities"]:
            if info.get("mount-point"):
                mounts[info["dev-entry"]] = Path(info["mount-point"])
        return status, result
    if command == "detach" and "-force" not in args:
        mount = mounts.get(args[-1])
        if mount and (mount / ".DS_Store").is_file():
            finish_finder_layout(mount)
            mounts.pop(args[-1])
    return original_hdiutil(command, *args, **kwargs)


core.hdiutil = hdiutil
try:
    runpy.run_module("dmgbuild", run_name="__main__", alter_sys=True)
finally:
    for device in mounts:
        original_hdiutil("detach", "-force", device, plist=False)
    workspace.cleanup()
