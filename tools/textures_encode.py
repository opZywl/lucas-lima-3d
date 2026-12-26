import os
import subprocess
import time


def create(images, output, codec, srgb, extra=(), layers=0, levels=0, alpha=False):
    channels = 'R8G8B8A8' if alpha else 'R8G8B8'
    command = ['ktx', 'create', '--format', f'{channels}_{"SRGB" if srgb else "UNORM"}', '--assign-tf', 'srgb' if srgb else 'linear', '--assign-primaries', 'bt709' if srgb else 'none', '--threads', '2']
    if codec[0] == 'etc1s':
        command += ['--encode', 'basis-lz', '--clevel', '2', '--qlevel', str(codec[1])]
    else:
        command += ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', str(codec[1]), '--uastc-rdo-d', '8192', '--zstd', '19']
    command += ['--layers', str(layers)] if layers else []
    command += ['--levels', str(levels)] if levels else ['--generate-mipmap']
    os.makedirs(os.path.dirname(output), exist_ok=True)
    partial = f'{output}.{os.getpid()}.part'
    for attempt in range(4):
        result = subprocess.run([*command, *extra, *images, partial], capture_output=True, text=True)
        if not result.returncode:
            os.replace(partial, output)
            return
        time.sleep(4 * (attempt + 1))
    raise RuntimeError(f'{output}: exit {result.returncode} {result.stderr or result.stdout}')
