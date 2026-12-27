from setuptools import setup, find_packages

setup(
    name="dequa-cli",
    version="1.0.0",
    author="Dequa ETL Team",
    author_email="open-source@dequa-etl.io",
    description="Declarative IaC client tool for Dequa ETL data validation pipelines",
    long_description=open("README.md").read(),
    long_description_content_type="text/markdown",
    url="https://github.com/dequa-etl/dequa-etl-tool",
    packages=find_packages(),
    install_requires=[
        "requests>=2.28.0",
        "PyYAML>=6.0",
    ],
    classifiers=[
        "Programming Language :: Python :: 3",
        "License :: OSI Approved :: Apache Software License",
        "Operating System :: OS Independent",
    ],
    python_requires=">=3.10",
    entry_points={
        "console_scripts": [
            "dequa=dequa_cli.main:main",
        ],
    },
)
