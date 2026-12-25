from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        DeclareLaunchArgument('speed', default_value='8.0'),
        DeclareLaunchArgument('duration', default_value='60.0'),
        Node(package='tani_ros2', executable='bridge', name='tani_bridge', output='screen'),
        Node(package='tani_ros2', executable='drive_route', name='drive_route', output='screen',
             arguments=['--speed', LaunchConfiguration('speed'), '--duration', LaunchConfiguration('duration')]),
    ])
