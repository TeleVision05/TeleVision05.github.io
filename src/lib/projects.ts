import { getCollection, type CollectionEntry } from 'astro:content';
import { mediaFor } from './media';
import { tierOrder } from '../data/site';

export type Project = CollectionEntry<'projects'>;

/** Every project, featured first, then by each tier's own order. */
export async function allProjects(): Promise<Project[]> {
  return (await getCollection('projects', (p) => !p.data.hidden)).sort(
    (a, b) =>
      tierOrder.indexOf(a.data.tier) - tierOrder.indexOf(b.data.tier) ||
      a.data.order - b.data.order ||
      b.data.year - a.data.year,
  );
}

export type Badge = { label: string; href?: string; live: boolean; icon: string };

/** What a visitor can actually do with a project, strongest first. */
export function badgesFor(p: Project): Badge[] {
  const d = p.data;
  const out: Badge[] = [];
  if (d.play)
    out.push({
      label: 'Play in browser',
      href: `/projects/${p.id}/#demo`,
      live: true,
      icon: 'solar:gamepad-linear',
    });
  if (d.live)
    out.push({
      label: 'Live demo',
      href: `/projects/${p.id}/#demo`,
      live: true,
      icon: 'solar:global-linear',
    });
  if (mediaFor(p.id).videos.length)
    out.push({ label: 'Video', live: false, icon: 'solar:videocamera-record-linear' });
  if (d.repo && !d.repoPrivate)
    out.push({ label: 'Source', href: d.repo, live: false, icon: 'simple-icons:github' });
  return out;
}
