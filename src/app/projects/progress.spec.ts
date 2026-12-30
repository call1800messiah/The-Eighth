import { projectProgress } from './progress';

describe('projectProgress', () => {
  const requirement = (currentPoints: number, requiredPoints: number) => ({ id: 'r', skill: 's', threshold: 0, currentPoints, requiredPoints });

  it('is done only when every check has its points, not by the sum', () => {
    expect(projectProgress({ requirements: [requirement(30, 10), requirement(0, 10)] })).toEqual({ current: 30, required: 20, percent: 100, done: false });
    expect(projectProgress({ requirements: [requirement(10, 10), requirement(12, 10)] }).done).toBeTrue();
  });

  it('rounds, but not up to 100 %', () => {
    expect(projectProgress({ requirements: [requirement(150, 198)] }).percent).toBe(76);
    expect(projectProgress({ requirements: [requirement(199, 200)] }).percent).toBe(99);
  });

  it('is open without points to gather', () => {
    expect(projectProgress({ requirements: [] })).toEqual({ current: 0, required: 0, percent: 0, done: false });
    expect(projectProgress({ requirements: [requirement(0, 0)] }).done).toBeFalse();
  });
});
