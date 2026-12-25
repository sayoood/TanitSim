from setuptools import setup
package_name = 'tani_ros2'
setup(
    name=package_name,
    version='0.113.0',
    packages=[package_name],
    data_files=[
        ('share/ament_index/resource_index/packages', ['resource/' + package_name]),
        ('share/' + package_name, ['package.xml']),
        ('share/' + package_name + '/launch', ['launch/bridge.launch.py', 'launch/drive.launch.py']),
    ],
    install_requires=['setuptools'],
    zip_safe=True,
    maintainer='TaniWorld',
    maintainer_email='none@example.com',
    description='ROS 2 bridge and example nodes for the TaniWorld simulator',
    license='Proprietary',
    entry_points={'console_scripts': [
        'bridge = tani_ros2.bridge:main',
        'drive_route = tani_ros2.drive_route:main',
        'probe = tani_ros2.probe:main',
    ]},
)
