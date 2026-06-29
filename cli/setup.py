from setuptools import setup, find_packages

setup(
    name="aegis-cli",
    version="1.0.0",
    author="Aegis ETL Team",
    author_email="open-source@aegis-etl.io",
    description="Declarative IaC client tool for Aegis ETL data validation pipelines",
    long_description=open("README.md").read(),
    long_description_content_type="text/markdown",
    url="https://github.com/aegis-etl/aegis-cli",
    packages=find_packages(),
    install_requires=[
        "requests>=2.28.0",
        "PyYAML>=6.0",
    ],
    classifiers=[
        "Programming Language :: Python :: 3",
        "License :: OSI Approved :: MIT License",
        "Operating System :: OS Independent",
    ],
    python_requires=">=3.8",
    entry_points={
        "console_scripts": [
            "aegis=aegis_cli.main:main",
        ],
    },
)
