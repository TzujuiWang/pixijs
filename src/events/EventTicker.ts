import type { EventSystem } from './EventSystem';

/** @advanced */
class EventsTickerClass
{
    /** The event system. */
    public events: EventSystem;
    /** The DOM element to listen to events on. */
    public domElement: HTMLElement;
    /** The frequency that fake events will be fired. */
    public interactionFrequency = 10;

    private _didMove = false;
    private _schedulerId: number | null = null;
    private _pauseUpdate = true;

    /**
     * Initializes the event ticker.
     * @param events - The event system.
     */
    public init(events: EventSystem): void
    {
        this.removeTickerListener();
        this.events = events;
        this.interactionFrequency = 10;
        this._didMove = false;
        this._schedulerId = null;
        this._pauseUpdate = true;
    }

    /** Whether to pause the update checks or not. */
    get pauseUpdate(): boolean
    {
        return this._pauseUpdate;
    }

    set pauseUpdate(paused: boolean)
    {
        this._pauseUpdate = paused;
    }

    /** Adds the ticker listener. */
    public addTickerListener(): void
    {
        if (this._schedulerId !== null || !this.domElement)
        {
            return;
        }

        this._schedulerId = this.events.renderer.scheduler.repeat(
            () => this._tickerUpdate(),
            this.interactionFrequency,
            false,
        );
    }

    /** Removes the ticker listener. */
    public removeTickerListener(): void
    {
        if (this._schedulerId === null)
        {
            return;
        }

        this.events.renderer.scheduler.cancel(this._schedulerId);
        this._schedulerId = null;
    }

    /** Sets flag to not fire extra events when the user has already moved there mouse */
    public pointerMoved(): void
    {
        this._didMove = true;
    }

    /** Updates the state of interactive objects. */
    private _update(): void
    {
        if (!this.domElement || this._pauseUpdate)
        {
            return;
        }

        // if the user move the mouse this check has already been done using the mouse move!
        if (this._didMove)
        {
            this._didMove = false;

            return;
        }

        // eslint-disable-next-line dot-notation
        const rootPointerEvent = this.events['_rootPointerEvent'];

        if (this.events.supportsTouchEvents && (rootPointerEvent as PointerEvent).pointerType === 'touch')
        {
            return;
        }

        globalThis.document.dispatchEvent(this.events.supportsPointerEvents ? new PointerEvent('pointermove', {
            clientX: rootPointerEvent.clientX,
            clientY: rootPointerEvent.clientY,
            pointerType: rootPointerEvent.pointerType,
            pointerId: rootPointerEvent.pointerId,
        }) : new MouseEvent('mousemove', {
            clientX: rootPointerEvent.clientX,
            clientY: rootPointerEvent.clientY,
        }));
    }

    /**
     * Updates the state of interactive objects if at least {@link interactionFrequency}
     * milliseconds have passed since the last invocation.
     *
     * Invoked by a repeating task from the owning renderer scheduler.
     */
    private _tickerUpdate(): void
    {
        this._update();
    }

    /** Destroys the event ticker. */
    public destroy(): void
    {
        this.removeTickerListener();
        this.events = null;
        this.domElement = null;
        this._didMove = false;
        this._schedulerId = null;
        this._pauseUpdate = true;
    }
}

/**
 * This class handles automatic firing of PointerEvents
 * in the case where the pointer is stationary for too long.
 * This is to ensure that hit-tests are still run on moving objects.
 * @since 7.2.0
 * @category events
 * @class
 * @advanced
 */
export const EventsTicker = new EventsTickerClass();
