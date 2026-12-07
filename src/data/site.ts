export const profile = {
  name: 'Tarun Vadapalli',
  email: 'tarun.vadapalli.1@gmail.com',
  github: 'https://github.com/TeleVision05',
  linkedin: 'https://www.linkedin.com/in/tarun-vadapalli',
};

/** The About section, shared by the home page and the portfolio PDF. */
export const about = [
  "I'm a robotics engineering student at UC Riverside, graduating in 2028. I like work where software meets the physical world: cameras that measure things, simulations that have to obey physics, models that run on the device, and robots that have to move through the real world.",
  "I started building a VR cricket game in 2021, and a lot of my projects still come back to cricket. Today I ship production code at Hemut, build VR and research 3D reconstruction at UCR's XCITE IDEA Lab, and spend the rest of my time on the projects here. I'm looking for AI, robotics and software engineering internships.",
];

export type Category = 'robotics' | 'ai' | 'simulation' | 'apps';

// Accent colors follow the robotics axis convention (X red, Y green, Z blue), plus violet for AI.
export const categories: Record<Category, { name: string; axis: 'x' | 'y' | 'z' | 'w' }> = {
  robotics: { name: 'Robotics & vision', axis: 'z' },
  ai: { name: 'AI & ML', axis: 'w' },
  simulation: { name: 'Simulation & games', axis: 'x' },
  apps: { name: 'Apps & tools', axis: 'y' },
};

export const categoryOrder: Category[] = ['robotics', 'ai', 'simulation', 'apps'];

export type Tier = 'featured' | 'more' | 'archive';
export const tierOrder: Tier[] = ['featured', 'more', 'archive'];

export const experience = [
  {
    role: 'Software Engineer Intern',
    org: 'Hemut (YC X25)',
    when: 'Jan 2026 — now',
    points: [
      'Shipped 55+ merged PRs across a Next.js/FastAPI backend and a React Native (Expo) driver app, owning features from PostgreSQL schema to UI.',
      'Built driver auth on PropelAuth: a headless Sign in with Apple token exchange, JWT refresh-token rotation, RBAC roles and invitations.',
      'Shipped real-time driver–dispatcher messaging over WebSockets with threads, mentions, unread tracking and S3-backed attachments.',
      'Backed document upload and re-upload flows with 80+ integration and unit tests across CRM, freight and messaging CI.',
    ],
  },
  {
    role: 'Full-stack Developer',
    org: 'Atri Tech',
    when: 'Oct 2025 — now',
    points: [
      'Multi-tenant SaaS on Firebase with role-based access, serving 50+ client organizations.',
      'Cross-platform React Native apps with real-time sync, and config-driven forms that generate compliance PDFs.',
    ],
  },
  {
    role: 'AR/VR Developer',
    org: 'XCITE IDEA Lab, UC Riverside',
    when: 'Jun 2025 — now',
    points: [
      'Unity experiences for Meta Quest 2 that hold 90 FPS on standalone hardware.',
      'Research on Gaussian Splatting and 3D reconstruction, with a Python/FastAPI prototype pipeline.',
    ],
  },
  {
    role: 'Software Engineering Intern',
    org: 'Hindu YUVA USA',
    when: 'Jun 2025 — Oct 2025',
    points: [
      'Migrated a legacy PHP backend to Node.js and ran AWS deployments (EC2, S3, CloudWatch).',
    ],
  },
];

export const education = {
  school: 'University of California, Riverside',
  degree: 'B.S. Robotics Engineering',
  when: '2024 — 2028',
};

/** Grouped from the resume and from what the projects on this site actually use. */
export const skills: { group: string; items: string[] }[] = [
  { group: 'Languages', items: ['Python', 'TypeScript', 'C#', 'C++', 'Java', 'SQL', 'GLSL'] },
  {
    group: 'AI & vision',
    items: ['PyTorch', 'ONNX Runtime', 'YOLO', 'OpenCV', 'MediaPipe', 'Ollama', 'whisper.cpp'],
  },
  {
    group: 'Robotics & sim',
    items: ['MuJoCo', 'Unity', 'Godot', 'Three.js', 'WebGL', 'Gaussian Splatting', 'Blender'],
  },
  {
    group: 'Software',
    items: ['React', 'React Native', 'Next.js', 'FastAPI', 'Node.js', 'WebSockets'],
  },
  { group: 'Cloud & data', items: ['PostgreSQL', 'AWS', 'GCP', 'Firebase', 'Docker'] },
];
