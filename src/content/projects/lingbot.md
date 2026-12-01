---
title: 'LingBot-Map for Mac'
summary: 'My Apple Silicon and CPU port of the open-source LingBot-Map reconstruction model, plus scripts that turn a walkthrough video into a 3D point cloud on a Mac with no GPU.'
category: 'robotics'
status: 'working'
year: 2026
stack: ['Python', 'PyTorch', 'Bash', 'viser', 'trimesh']
repo: 'https://github.com/TeleVision05/Lingbot'
repoPrivate: false
live: ''
play: ''
tier: 'featured'
order: 6
---

## What it does

This reconstructs a video of a room into a 3D point cloud you can orbit in a browser viewer, export as GLB or PLY, or render as an orbit video. The reconstruction model is not mine. It is [LingBot-Map](https://github.com/robbyant/lingbot-map) by its original authors, which predicts camera poses and depth from video. What I did is make it run on a Mac without a GPU and wrap it in scripts.

## What is mine and what is not

- **Original (not mine):** the LingBot-Map model, its architecture, training and the 4.3 GB weights, and the point-cloud viewer.
- **Mine, in my fork:** a small compatibility patch of about 90 lines across three files. It picks Apple's GPU (MPS) or the CPU when CUDA is missing, forces the portable attention path on non-CUDA machines, uses float32 for the positional encoding on Apple Silicon, replaces invalid camera poses before display, and guards a viewer callback so the scene finishes loading.
- **Mine, in this repo:** about 700 lines of setup, weight download, run, GLB export and orbit-render scripts, with tests.

## How it works

- My fork of lingbot-map carries the Mac and CPU fixes and is pinned as a git submodule.
- One setup script creates the Python environment, picks CUDA or CPU PyTorch wheels, and downloads the roughly 4.3 GB model weights.
- The model predicts a camera pose and depth map for each frame. Windowed inference processes long videos in chunks, and the points from each window are merged into one cloud.
- Export writes GLB (with camera overlays when available), PLY and the raw predictions. A software orbit renderer turns the PLY into an MP4 with ffmpeg.
- A full run on 487 frames took about 59 minutes on Apple Silicon and produced about 1.4 million points.

## What's next

- The GPU path is untested.
- The export script needs one more full end-to-end run after a refactor.
