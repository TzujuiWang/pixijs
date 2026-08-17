import { ExtensionType } from '../../../extensions/Extensions';
import { Ticker } from '../../../ticker/Ticker';

import type { Renderer } from '../types';
import type { System } from './system/System';

// start at one too keep it positive!
let uid = 1;

/**
 * The clock that drives scheduled renderer work.
 * @category rendering
 * @advanced
 */
export type SchedulerUpdateMode = 'system-ticker' | 'render';

/**
 * Options for the {@link SchedulerSystem}.
 * @category rendering
 * @advanced
 */
export interface SchedulerSystemOptions
{
    /**
     * Selects whether scheduled work is driven by Pixi's global system ticker or the
     * owning renderer's prerender runner.
     * @default 'system-ticker'
     * @advanced
     */
    schedulerUpdateMode?: SchedulerUpdateMode;
}

/**
 * The SchedulerSystem manages scheduled tasks with specific intervals.
 * @category rendering
 * @advanced
 */
export class SchedulerSystem implements System<SchedulerSystemOptions>
{
    /** @ignore */
    public static extension = {
        type: [
            ExtensionType.WebGLSystem,
            ExtensionType.WebGPUSystem,
            ExtensionType.CanvasSystem,
        ],
        name: 'scheduler',
        priority: 0,
    } as const;

    /** Preserve Pixi's existing global-ticker behavior by default. */
    public static defaultOptions: SchedulerSystemOptions = {
        schedulerUpdateMode: 'system-ticker',
    };

    private _renderer?: Renderer;
    private _subscription: SchedulerUpdateMode | null = null;

    private readonly _tasks: {
        func: (elapsed: number) => void;
        duration: number;
        offset: number
        start: number;
        last: number;
        repeat: boolean;
        id: number;
    }[] = [];

    /** a small off set to apply to the repeat schedules. This is just to make sure they run at slightly different times */
    private _offset = 0;

    constructor(renderer?: Renderer)
    {
        this._renderer = renderer;
    }

    /**
     * Initializes the scheduler system and subscribes to its selected clock.
     * @param options - The clock mode to use for scheduled work.
     */
    public init(options: SchedulerSystemOptions = SchedulerSystem.defaultOptions): void
    {
        const mode = options.schedulerUpdateMode ?? SchedulerSystem.defaultOptions.schedulerUpdateMode;

        if (mode !== 'render' && mode !== 'system-ticker')
        {
            throw new Error(`Unknown SchedulerSystem update mode: ${String(mode)}`);
        }

        this._unsubscribe();

        if (mode === 'render')
        {
            if (!this._renderer)
            {
                throw new Error('SchedulerSystem render mode requires an owning renderer.');
            }

            this._renderer.runners.prerender.add(this);
        }
        else
        {
            Ticker.system.add(this._update, this);
        }

        this._subscription = mode;
    }

    /**
     * Schedules a repeating task.
     * @param func - The function to execute.
     * @param duration - The interval duration in milliseconds.
     * @param useOffset - this will spread out tasks so that they do not all run at the same time
     * @returns The unique identifier for the scheduled task.
     */
    public repeat(func: (elapsed: number) => void, duration: number, useOffset = true): number
    {
        const id = uid++;

        let offset = 0;

        if (useOffset)
        {
            this._offset += 1000;
            offset = this._offset;
        }

        this._tasks.push({
            func,
            duration,
            start: performance.now(),
            offset,
            last: performance.now(),
            repeat: true,
            id
        });

        return id;
    }

    /**
     * Cancels a scheduled task.
     * @param id - The unique identifier of the task to cancel.
     */
    public cancel(id: number): void
    {
        for (let i = 0; i < this._tasks.length; i++)
        {
            if (this._tasks[i].id === id)
            {
                this._tasks.splice(i, 1);

                return;
            }
        }
    }

    /** Runs scheduled work immediately before a renderer render. */
    public prerender(): void
    {
        if (this._subscription === 'render')
        {
            this._update();
        }
    }

    /**
     * Updates and executes the scheduled tasks.
     * @private
     */
    private _update(): void
    {
        const now = performance.now();

        for (let i = 0; i < this._tasks.length; i++)
        {
            const task = this._tasks[i];

            if ((now - task.offset) - task.last >= task.duration)
            {
                const elapsed = now - task.start;

                task.func(elapsed);
                task.last = now;
            }
        }
    }

    /**
     * Destroys the scheduler system and removes all tasks.
     * @internal
     */
    public destroy(): void
    {
        this._unsubscribe();

        this._tasks.length = 0;
        this._renderer = undefined;
    }

    private _unsubscribe(): void
    {
        if (this._subscription === 'system-ticker')
        {
            Ticker.system.remove(this._update, this);
        }

        // AbstractRenderer discovers the prerender method before init. Remove that
        // provisional registration in system-ticker mode and the active one in render mode.
        this._renderer?.runners.prerender.remove(this);

        this._subscription = null;
    }
}
