import { Application } from '../Application';
import { extensions, ExtensionType } from '~/extensions';

describe('Application initialization failure', () =>
{
    it('lets the caller destroy the stage after renderer initialization rejects', async () =>
    {
        const initError = new Error('renderer init failed');
        const canvas = document.createElement('canvas');
        let rendererFaultDestroyCount = 0;

        class InitFaultSystem
        {
            public static extension = {
                type: ExtensionType.WebGLSystem,
                name: 'test-application-init-fault',
                priority: -3,
            } as const;

            public init()
            {
                throw initError;
            }

            public destroy()
            {
                rendererFaultDestroyCount++;
            }
        }

        const app = new Application();
        const stage = app.stage;
        const stageDestroy = jest.spyOn(stage, 'destroy');

        extensions.add(InitFaultSystem);

        try
        {
            await expect(app.init({
                canvas,
                preference: ['webgl'],
                skipExtensionImports: true,
            })).rejects.toBe(initError);

            expect(rendererFaultDestroyCount).toBe(1);
            expect(app.stage).toBe(stage);
            expect(app.renderer).toBeUndefined();
            expect(() => app.destroy()).not.toThrow();
            expect(stageDestroy).toHaveBeenCalledOnce();
            expect(() => app.destroy()).not.toThrow();
            expect(stageDestroy).toHaveBeenCalledOnce();
        }
        finally
        {
            extensions.remove(InitFaultSystem);
        }
    });
});
