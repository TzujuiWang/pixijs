import { WebGLRenderer } from '../../gl/WebGLRenderer';
import { SchedulerSystem } from '../SchedulerSystem';
import { SystemRunner } from '../system/SystemRunner';
import { Ticker } from '~/ticker/Ticker';

import type { WebGLOptions } from '../../gl/WebGLRenderer';
import type { Renderer } from '../../types';
import type { ApplicationOptions } from '~/app/Application';

const createRenderer = () =>
    ({
        runners: {
            prerender: new SystemRunner('prerender'),
        },
    } as unknown as Renderer);

describe('SchedulerSystem', () =>
{
    afterEach(() =>
    {
        jest.restoreAllMocks();
    });

    it('uses the system ticker by default and removes its subscription exactly once', () =>
    {
        const system = Ticker.system;
        const systemGetter = jest.spyOn(Ticker, 'system', 'get');
        const renderer = createRenderer();
        const add = jest.spyOn(system, 'add');
        const remove = jest.spyOn(system, 'remove');
        const scheduler = new SchedulerSystem(renderer);

        // AbstractRenderer registers systems with matching runner methods before init.
        renderer.runners.prerender.add(scheduler);
        scheduler.init();
        scheduler.destroy();
        scheduler.destroy();

        expect(SchedulerSystem.defaultOptions.schedulerUpdateMode).toBe('system-ticker');
        expect(add).toHaveBeenCalledTimes(1);
        expect(remove).toHaveBeenCalledTimes(1);
        expect(systemGetter).toHaveBeenCalledTimes(2);
        expect(renderer.runners.prerender.items).toHaveLength(0);

        system.stop();
    });

    it('uses the renderer prerender runner without touching the system ticker', () =>
    {
        const systemGetter = jest.spyOn(Ticker, 'system', 'get');
        const renderer = createRenderer();
        const scheduler = new SchedulerSystem(renderer);

        scheduler.init({ schedulerUpdateMode: 'render' });

        expect(systemGetter).not.toHaveBeenCalled();
        expect(renderer.runners.prerender.items).toEqual([scheduler]);

        scheduler.destroy();

        expect(systemGetter).not.toHaveBeenCalled();
        expect(renderer.runners.prerender.items).toHaveLength(0);
    });

    it('rejects an unknown runtime update mode', () =>
    {
        const scheduler = new SchedulerSystem(createRenderer());

        expect(() => scheduler.init({ schedulerUpdateMode: 'invalid' as never }))
            .toThrow('Unknown SchedulerSystem update mode: invalid');
    });

    it('advances repeats from prerender time, supports cancel, and stops after destroy', () =>
    {
        let now = 0;
        const performanceNow = jest.spyOn(performance, 'now').mockImplementation(() => now);
        const renderer = createRenderer();
        const scheduler = new SchedulerSystem(renderer);
        const callback = jest.fn();

        scheduler.init({ schedulerUpdateMode: 'render' });
        const id = scheduler.repeat(callback, 10, false);

        now = 5;
        renderer.runners.prerender.emit();
        expect(callback).not.toHaveBeenCalled();

        now = 10;
        renderer.runners.prerender.emit();
        expect(callback).toHaveBeenCalledWith(10);

        now = 20;
        renderer.runners.prerender.emit();
        expect(callback).toHaveBeenCalledTimes(2);

        scheduler.cancel(id);
        now = 30;
        renderer.runners.prerender.emit();
        expect(callback).toHaveBeenCalledTimes(2);

        scheduler.destroy();
        now = 40;
        renderer.runners.prerender.emit();
        expect(callback).toHaveBeenCalledTimes(2);
        expect(performanceNow).toHaveBeenCalled();
    });

    it('keeps a render-mode scheduler after earlier prerender systems on a real renderer', async () =>
    {
        const systemGetter = jest.spyOn(Ticker, 'system', 'get');
        const renderer = new WebGLRenderer();

        await renderer.init({ width: 1, height: 1, schedulerUpdateMode: 'render' });

        expect(renderer.runners.prerender.items.indexOf(renderer.scheduler))
            .toBeGreaterThan(renderer.runners.prerender.items.indexOf(renderer.gc));
        expect(systemGetter).not.toHaveBeenCalled();

        renderer.destroy();
    });

    it('accepts the scheduler mode in shared renderer and application options', () =>
    {
        const rendererOptions: Partial<WebGLOptions> = { schedulerUpdateMode: 'render' };
        const applicationOptions: Partial<ApplicationOptions> = { schedulerUpdateMode: 'render' };

        expect(rendererOptions.schedulerUpdateMode).toBe('render');
        expect(applicationOptions.schedulerUpdateMode).toBe('render');
    });
});
