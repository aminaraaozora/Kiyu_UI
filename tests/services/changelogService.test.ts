import { describe, expect, it } from 'vitest';
import { recentCommits } from '../../src/services/changelogService.js';

describe('recentCommits', () => {
  it('reads the live git history of this checkout', async () => {
    const commits = await recentCommits(3);
    expect(commits.length).toBeGreaterThan(0);
    for (const commit of commits) {
      expect(commit.hash).toMatch(/^[0-9a-f]{7,}$/);
      expect(commit.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(commit.vi.length).toBeGreaterThan(0);
      expect(commit.en.length).toBeGreaterThan(0);
    }
  });

  it('returns the newest commit first', async () => {
    const [newest, older] = await recentCommits(2);
    expect(newest!.hash).not.toBe(older!.hash);
    expect(new Date(newest!.date).getTime()).toBeGreaterThanOrEqual(new Date(older!.date).getTime());
  });

  it('strips the conventional-commit prefix from the subject', async () => {
    const commits = await recentCommits(10);
    expect(commits.every((commit) => !/^(feat|fix|chore|test|docs)\(/.test(commit.en))).toBe(true);
  });
});
