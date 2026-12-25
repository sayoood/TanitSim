from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        DeclareLaunchArgument('port', default_value='8795'),
        DeclareLaunchArgument('host', default_value='127.0.0.1'),
        Node(package='tani_ros2', executable='bridge', name='tani_bridge', output='screen',
             arguments=['--port', LaunchConfiguration('port'), '--host', LaunchConfiguration('host')]),
    ])
