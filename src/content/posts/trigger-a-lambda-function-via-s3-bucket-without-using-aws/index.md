---
title: "Trigger a lambda function via S3 Bucket without using AWS!"
description: "Use LocalStack to trigger a Python Lambda when a file lands in S3. Upload a test file with the AWS CLI and check the logs on your own machine."
pubDate: 2024-11-01
topics: ["Infrastructure", "Developer Tools"]
tags: ["AWS", "Lambda", "S3", "CloudWatch"]
mediumUrl: "https://nikhiladigaz.medium.com/trigger-a-lambda-function-via-s3-bucket-without-using-aws-5830d65e07d2"
---

We all know the pain of developing serverless solutions using lambda functions 🤦. Testing them and debugging them is a headache. I have wondered many times if there was an easy solution to solve this problem and it turns out that there is a very good solution. [Localstack](https://www.localstack.cloud/)! 🤩

![](./image-01.gif)

### Introduction

_**LocalStack** is an open-source tool that emulates (or “mocks”) many of the services provided by Amazon Web Services (AWS) on your local machine, which allows developers to run applications locally without needing a connection to AWS. It’s particularly useful for testing and developing cloud-native applications without incurring cloud costs or needing internet access._

![Adding an object to a local S3 bucket triggers a Lambda function that sends logs to CloudWatch.](./image-02.png)
_Problem statement architecture_

### Setup 💻

Let’s follow the installation guide and get started.

One of the best things about localstack is its amazing documentation. It’s very easy to understand and follow. There are multiple ways to install localstack as per the official docs.

1.  Using **homebrew**
2.  Downloading the binary executable
3.  Using the **Localstack Desktop app**
4.  Using **docker-compose** & **Docker**

Let’s choose the one I consider the easiest, using homebrew.

It’s as simple as running a single command

```bash
brew install localstack/tap/localstack-cli
```

Once you run this, check if the installation was successful by checking the version of localstack cli.

```bash
localstack --version
```

You also need docker and aws-cli to make this work, so install that as well. I’ll provide links to install those tools

[Installing AWS CLI Using Homebrew: A Simple Guide](https://medium.com/@jeffreyomoakah/installing-aws-cli-using-homebrew-a-simple-guide-486df9da3092)

[Mac](https://docs.docker.com/desktop/install/mac-install/)

Once all this is done, let’s configure the AWS CLI tool and give it some dummy credentials so that we can use it with the boto3 package later if we want to.

![The AWS CLI configuration uses dummy credentials, us-east-1 as the default region and no default output format.](./image-03.png)
_Configuring aws cli with dummy credentials_

To emulate AWS services, we need to start the localstack server which creates a docker container that helps us behind the scenes to run services.

Let’s do that by running the following command

```bash
localstack start -d
```

This starts the localstack server in detached mode. You can also run it in the foreground if you want to monitor the logs from localstack service in case anything goes wrong and you want to debug.

You can find the list of all services available in the localstack community version on this page. 🕵️

[AWS Service Feature Coverage](https://docs.localstack.cloud/user-guide/aws/feature-coverage/)

It’s amazing that popular services like **API Gateway**, **DynamoDB**, **CloudWatch**, **EC2**, **SQS**, etc are available free of cost and can be emulated offline! ⭐️

### Implementation ⌨️

Let’s jump into creating the S3 bucket using localstack now.

```bash
aws s3api create-bucket --bucket test-bucket --endpoint-url=http://localhost:4566
```

Running this command will create a bucket called test-bucket which is fully offline and a replica of an S3 bucket in your system. How cool is this?!

You can test adding files to the bucket using this command. I’m going to add an image file named `Nikhil_Adiga.png`

```bash
aws s3api put-object --bucket test-bucket --key Nikhil_Adiga.png --body Nikhil_Adiga.png --endpoint-url=http://localhost:4566
```

Now to check the contents of this bucket we can use this command 🪣

```bash
 aws s3api list-objects --bucket test-bucket --endpoint-url=http://localhost:4566

# This command yields the following output
{
    "Contents": [
        {
            "Key": "Nikhil_Adiga.png",
            "LastModified": "2024-11-01T04:47:42+00:00",
            "ETag": "\"24f3ec7c481c5f1a3e613ee0cbcd5bb2\"",
            "Size": 1552069,
            "StorageClass": "STANDARD",
            "Owner": {
                "DisplayName": "webfile",
                "ID": "75aa57f09aa0c8caeab4f8c24e99d10f8e7faeebf76c078efc7c6caea54ba06a"
            }
        }
    ]
}
```

Awesome! Now we have a fully functional S3 bucket that we can interact with using either command line or boto3 package programmatically 💃 Let’s move on to the lambda function now. Similar to the S3 bucket, it’s very easy to create a lambda function using localstack. We just need to run a bunch of simple commands.

First, create a simple lambda function. As a starter, I have created a simple Python lambda function that prints the bucket name and object name if the function is triggered via S3 bucket or another message if invoked normally using the function URL. Name this function `handler.py`

```python
import json
import logging

# Configure the logger
logger = logging.getLogger()
logger.setLevel(logging.INFO)

def lambda_handler(event, context):
    
    # Initialize the message
    message = "Hello from Lambda!"
    
    # Check if the event is from S3
    if 'Records' in event and event['Records'][0]['eventSource'] == 'aws:s3':
        # Extract bucket name and object key
        bucket_name = event['Records'][0]['s3']['bucket']['name']
        object_key = event['Records'][0]['s3']['object']['key']
        
        # Log the bucket name and object key
        logger.info("Bucket: %s, Object Key: %s", bucket_name, object_key)
        
        # Update the message to include the object key
        message = f"File '{object_key}' was uploaded to bucket '{bucket_name}'."
    else:
        # Handle other event sources if necessary
        logger.warning("Event source is not S3.")
    
    # Return the response
    return {
        "statusCode": 200,
        "body": json.dumps({"message": message})
    }
```

I’ve written a simple shell script to create this lambda function locally. The code is pretty self-explanatory. Similar to uploading a lambda function in the AWS console we need to create a **zip folder of the lambda function** and use it to create the lambda function, wait for it to become active, and create an endpoint to invoke it. 📃

```bash
#!/bin/bash

# Define variables
ENDPOINT_URL="http://localhost:4566"
FUNCTION_NAME="hello-world"
RUNTIME="python3.9"
TIMEOUT=10
ZIP_FILE="lambda_function.zip"
HANDLER="handler.lambda_handler"
ROLE_ARN="arn:aws:iam::000000000000:role/lambda-role"
ENV_VARS="Variables={STAGE=local}"

# Delete existing zip file
rm -f $ZIP_FILE

# Zip new code
zip $ZIP_FILE handler.py

# Delete existing Lambda function
aws --endpoint-url=$ENDPOINT_URL lambda delete-function --function-name $FUNCTION_NAME

# Create new Lambda function
aws --endpoint-url=$ENDPOINT_URL lambda create-function \
    --function-name $FUNCTION_NAME \
    --runtime $RUNTIME \
    --timeout $TIMEOUT \
    --zip-file fileb://$ZIP_FILE \
    --handler $HANDLER \
    --role $ROLE_ARN \
    --environment $ENV_VARS

# Wait for the Lambda function to become active
aws --endpoint-url=$ENDPOINT_URL lambda wait function-active-v2 --function-name $FUNCTION_NAME

# Create a function URL to invoke the function
aws --endpoint-url=$ENDPOINT_URL lambda create-function-url-config \
    --function-name $FUNCTION_NAME \
    --auth-type NONE
```

Now let’s think about debugging this. We can invoke the lambda function using a client tool like Postman or curl. Usually, lambda functions are debugged using **CloudWatch**, and surprise, surprise, even that can be emulated using localstack! I have written a simple shell script to get the debug logs for your lambda function. This script always prints the latest logs in the log stream ⏰

```bash
#!/bin/bash

# Set variables
ENDPOINT_URL="http://localhost:4566"
LOG_GROUP_NAME="/aws/lambda/hello-world"

# Fetch the latest log stream name
LATEST_LOG_STREAM=$(aws --endpoint-url=$ENDPOINT_URL logs describe-log-streams \
    --log-group-name $LOG_GROUP_NAME \
    --order-by LastEventTime \
    --descending \
    --limit 1 \
    --query 'logStreams[0].logStreamName' \
    --output text)

# Check if a log stream was found
if [ "$LATEST_LOG_STREAM" == "None" ]; then
    echo "No log streams found for the log group: $LOG_GROUP_NAME"
    exit 1
fi

echo "Latest log stream: $LATEST_LOG_STREAM"

# Retrieve log events from the latest log stream
aws --endpoint-url=$ENDPOINT_URL logs get-log-events \
    --log-group-name $LOG_GROUP_NAME \
    --log-stream-name "$LATEST_LOG_STREAM" \
    --limit 10 \
    --query 'events[*].message' \
    --output text
```

> According to the localstack docs, we can also enable **real-time logging** using our IDE (VScode or PyCharm) but since this is a simple tutorial I’ll let you explore that on your own. There’s a very nice video on YouTube explaining this process.

<iframe src="https://www.youtube-nocookie.com/embed/DFS3CnB-Z0k" title="YouTube video" loading="lazy" class="article-embed article-embed--video" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>

Phew! That was a lot of commands 😅 Now the final step is to **trigger** the function whenever a file is inserted into our S3 bucket. This is how you can do it using localstack.

Add permission to the lambda function that you created so that it can be triggered via s3 bucket using this command.

```bash
# Add permission to lambda function to be triggered by s3 bucket
aws --endpoint-url=http://localhost:4566 lambda add-permission \
    --function-name hello-world \
    --principal s3.amazonaws.com \
    --statement-id s3invoke \
    --action "lambda:InvokeFunction" \
    --source-arn arn:aws:s3:::test-bucket
```

Now add notification configuration to the s3 bucket so that it can invoke the lambda function whenever a file is inserted into the bucket ✅

```bash
# Add notification configuration to the s3 bucket so that it triggers lambda function on file insertion
aws --endpoint-url=http://localhost:4566 s3api put-bucket-notification-configuration \
    --bucket test-bucket \
    --notification-configuration '{
        "LambdaFunctionConfigurations": [
            {
                "LambdaFunctionArn": "arn:aws:lambda:us-east-1:000000000000:function:hello-world",
                "Events": ["s3:ObjectCreated:*"]
            }
        ]
    }'
```

That’s it. Now it’s time to test the entire process. Insert a file into the bucket using the command provided previously and then check the logs for the lambda function using the script. **Voila!** On inserting a new object to the s3 bucket the lambda function must have triggered successfully. If you face any issues during this phase you might have made a mistake when specifying ❌

1.  **Bucket name**
2.  **Bucket ARN**
3.  **Function ARN**
4.  **Function name**

Double-check all of these and test the entire process again.

### Conclusion

In this article, we’ve delved into the process of setting up a local development environment for AWS Lambda functions, leveraging LocalStack. We’ve explored how to trigger Lambda functions using S3 object insertions, simulating real-world scenarios without requiring an actual AWS account.

By following these steps, developers can:

-   **Accelerate Development:** Quickly iterate on Lambda functions and test different scenarios 🚀
-   **Reduce Costs:** Avoid incurring AWS costs during the development and testing phases 💰
-   **Quickly test out POCs:** Don’t wait for your DevOps team to set the environment 😉
-   **Enhance Security:** Test functions in a controlled and isolated environment 🔒

As you continue your AWS development journey, consider using LocalStack to streamline your workflow and boost your productivity. By mastering this powerful tool, you can build robust and scalable applications utilizing multiple AWS services without ever having to create an account and worry about AWS Bills 💸
