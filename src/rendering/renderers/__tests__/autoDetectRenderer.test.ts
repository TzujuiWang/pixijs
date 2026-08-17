import { extensions, ExtensionType } from '~/extensions';
import { autoDetectRenderer } from '~/rendering/renderers/autoDetectRenderer';

import type { WebGLRenderer } from '~/rendering/renderers/gl/WebGLRenderer';

describe('autoDetectRenderer', () =>
{
    it('destroys a renderer whose initialization rejects', async () =>
    {
        const initError = new Error('renderer init failed');
        const canvas = document.createElement('canvas');
        let destroyCount = 0;
        let partialRenderer: WebGLRenderer;
        let webGlContext: WebGLRenderingContext | WebGL2RenderingContext;

        class InitFaultSystem
        {
            public static extension = {
                type: ExtensionType.WebGLSystem,
                name: 'test-init-fault',
                priority: -3,
            } as const;

            constructor(renderer: WebGLRenderer)
            {
                partialRenderer = renderer;
            }

            public init()
            {
                webGlContext = partialRenderer.gl;

                expect(webGlContext).toBeDefined();
                expect(partialRenderer.canvas).toBe(canvas);

                throw initError;
            }

            public destroy()
            {
                destroyCount++;
            }
        }

        document.body.appendChild(canvas);
        extensions.add(InitFaultSystem);

        try
        {
            await expect(autoDetectRenderer({
                canvas,
                preference: ['webgl'],
                skipExtensionImports: true,
            })).rejects.toBe(initError);

            expect(destroyCount).toBe(1);
            expect(webGlContext.isContextLost()).toBeTrue();
            expect(document.body.contains(canvas)).toBeTrue();
        }
        finally
        {
            extensions.remove(InitFaultSystem);
            canvas.remove();
        }
    });

    it('reports both the initialization and cleanup faults', async () =>
    {
        const initError = new Error('renderer init failed');
        const cleanupError = new Error('renderer cleanup failed');
        const canvas = document.createElement('canvas');
        let caughtError: unknown;

        class CleanupFaultSystem
        {
            public static extension = {
                type: ExtensionType.WebGLSystem,
                name: 'test-cleanup-fault',
                priority: -3,
            } as const;

            public init()
            {
                throw initError;
            }

            public destroy()
            {
                throw cleanupError;
            }
        }

        extensions.add(CleanupFaultSystem);

        try
        {
            try
            {
                await autoDetectRenderer({
                    canvas,
                    preference: ['webgl'],
                    skipExtensionImports: true,
                });
            }
            catch (error)
            {
                caughtError = error;
            }

            expect(caughtError).toBeInstanceOf(AggregateError);
            expect((caughtError as AggregateError).errors).toEqual([initError, cleanupError]);
        }
        finally
        {
            extensions.remove(CleanupFaultSystem);
        }
    });
});
