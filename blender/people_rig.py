SOURCE = {
    'hips': 'Pelvis', 'spine': 'Spine', 'spine1': 'Spine1', 'chest': 'Spine2', 'neck': 'Neck', 'head': 'Head',
    'clavicleL': 'L Clavicle', 'armL': 'L UpperArm', 'foreL': 'L Forearm', 'handL': 'L Hand',
    'thumbL': 'L Finger0', 'thumbTipL': 'L Finger01', 'indexL': 'L Finger1', 'indexTipL': 'L Finger11', 'fingersL': 'L Finger2', 'fingersTipL': 'L Finger21',
    'clavicleR': 'R Clavicle', 'armR': 'R UpperArm', 'foreR': 'R Forearm', 'handR': 'R Hand',
    'thumbR': 'R Finger0', 'thumbTipR': 'R Finger01', 'indexR': 'R Finger1', 'indexTipR': 'R Finger11', 'fingersR': 'R Finger2', 'fingersTipR': 'R Finger21',
    'thighL': 'L Thigh', 'calfL': 'L Calf', 'footL': 'L Foot', 'toeL': 'L Toe0',
    'thighR': 'R Thigh', 'calfR': 'R Calf', 'footR': 'R Foot', 'toeR': 'R Toe0',
}
PARENT = {
    'hips': None, 'spine': 'hips', 'spine1': 'spine', 'chest': 'spine1', 'neck': 'chest', 'head': 'neck',
    'thighL': 'hips', 'calfL': 'thighL', 'footL': 'calfL', 'toeL': 'footL',
    'thighR': 'hips', 'calfR': 'thighR', 'footR': 'calfR', 'toeR': 'footR',
}
for side in 'LR':
    PARENT.update({
        'clavicle' + side: 'chest', 'arm' + side: 'clavicle' + side, 'fore' + side: 'arm' + side, 'hand' + side: 'fore' + side,
        'thumb' + side: 'hand' + side, 'thumbTip' + side: 'thumb' + side,
        'index' + side: 'hand' + side, 'indexTip' + side: 'index' + side,
        'fingers' + side: 'hand' + side, 'fingersTip' + side: 'fingers' + side,
    })
BONES = list(SOURCE)
INDEX = {name: i for i, name in enumerate(BONES)}


def nearest(source):
    name = source.split(' ', 1)[1] if ' ' in source else ''
    for bone, label in SOURCE.items():
        if label == name:
            return bone
    side = name[0]
    if 'Finger0' in name:
        return 'thumbTip' + side
    if 'Finger1' in name:
        return 'indexTip' + side
    if 'Finger' in name:
        return ('fingers' if name[-1] in '34' and len(name.split('Finger')[1]) == 1 else 'fingersTip') + side
    if name == 'Footsteps' or not name:
        return 'hips'
    return 'head'
