"""Generate the additive email stack; never edits the existing reviews stack."""
import json
from pathlib import Path
ref=lambda x:{'Ref':x}
sub=lambda x:{'Fn::Sub':x}
arn=lambda x:{'Fn::GetAtt':[x,'Arn']}
ctx=lambda why,must:{'com.aws.cloudformation.Context':{'why':why,'must':must}}
policy=lambda statements:{'Version':'2012-10-17','Statement':statements}
allow=lambda actions,resource:{'Effect':'Allow','Action':actions,'Resource':resource}
assume=policy([{'Effect':'Allow','Principal':{'Service':'lambda.amazonaws.com'},'Action':'sts:AssumeRole'}])
resources={}
def add(name,kind,props,why,must=(),**extra):
 resources[name]={'Type':kind,'Metadata':ctx(why,list(must)),'Properties':props,**extra}
for name,suffix in [('DatabaseSecret','database'),('ProviderSecret','provider')]:
 props={'Name':sub('karpilo-feedback/mail-'+suffix+'-${ResourceNamespace}'),'Description':'Feedback mail '+suffix+' credentials, server only'}
 if suffix=='database':props['GenerateSecretString']={'SecretStringTemplate':'{"username":"karpilo_feedback_mail_gateway"}','GenerateStringKey':'password','PasswordLength':40,'ExcludePunctuation':True}
 else:props['SecretString']='{}'
 add(name,'AWS::SecretsManager::Secret',props,'Separate provider and database credentials',['No subscriber credentials; no secrets in outputs'],DeletionPolicy='Retain',UpdateReplacePolicy='Retain')
add('DeadLetterQueue','AWS::SQS::Queue',{'SqsManagedSseEnabled':True,'MessageRetentionPeriod':1209600},'Retain failed intake deliveries for investigation and replay',['No automatic deletion before review; no public send permissions'],DeletionPolicy='Retain',UpdateReplacePolicy='Retain')
add('DeliveryQueue','AWS::SQS::Queue',{'SqsManagedSseEnabled':True,'VisibilityTimeout':180,'MessageRetentionPeriod':1209600,'RedrivePolicy':{'deadLetterTargetArn':arn('DeadLetterQueue'),'maxReceiveCount':5}},'Release receiver concurrency before database work; avoid starvation at account quota10',['Idempotent PostgreSQL writes; queue is delivery transport, not the authoritative store'],DeletionPolicy='Retain',UpdateReplacePolicy='Retain')
for queue in ['DeliveryQueue','DeadLetterQueue']:
 add(queue+'TransportPolicy','AWS::SQS::QueuePolicy',{'Queues':[ref(queue)],'PolicyDocument':policy([{'Effect':'Deny','Principal':'*','Action':'sqs:*','Resource':arn(queue),'Condition':{'Bool':{'aws:SecureTransport':'false'}}}])},'Require encrypted transport for this queue')
for name,secret,vpc in [('Writer','DatabaseSecret',True),('Receiver','ProviderSecret',False)]:
 statements=[allow(['secretsmanager:GetSecretValue'],ref(secret))]
 if name=='Receiver':statements.append(allow(['sqs:SendMessage'],arn('DeliveryQueue')))
 else:statements.append(allow(['sqs:ReceiveMessage','sqs:DeleteMessage','sqs:GetQueueAttributes'],arn('DeliveryQueue')))
 add(name+'Role','AWS::IAM::Role',{'AssumeRolePolicyDocument':assume,'ManagedPolicyArns':['arn:aws:iam::aws:policy/service-role/'+('AWSLambdaVPCAccessExecutionRole' if vpc else 'AWSLambdaBasicExecutionRole')],
  'Policies':[{'PolicyName':'FeedbackMailOnly','PolicyDocument':policy(statements)}]},'Restrict each stage to its own secret and required operation',['Receiver has no database secret; writer has no provider secret'])
 env={'FEEDBACK_MAIL_ENABLED':ref('Enabled'),'FEEDBACK_MAIL_SECRET_ARN':ref(secret),'FEEDBACK_MAIL_RECIPIENT':ref('Recipient')}
 env.update({'REVIEWS_HQ_PRINCIPAL_ARN':sub('arn:aws:iam::${AWS::AccountId}:user/${HqUser}'),'FEEDBACK_MAIL_QUEUE_ARN':arn('DeliveryQueue')} if vpc else {'FEEDBACK_MAIL_QUEUE_URL':ref('DeliveryQueue')})
 props={'FunctionName':sub('karpilo-feedback-mail-${ResourceNamespace}-'+name.lower()),'Runtime':'nodejs22.x','Handler':('runtime' if vpc else 'receiver')+'.handler',
  'Role':arn(name+'Role'),'Code':{'S3Bucket':ref('ArtifactBucket'),'S3Key':ref('ArtifactKey')},'MemorySize':256,'Timeout':25 if vpc else 29,
  'ReservedConcurrentExecutions':{'Fn::If':['IsEnabled',ref('AWS::NoValue'),0]},'Environment':{'Variables':env}}
 if vpc:
  props.pop('ReservedConcurrentExecutions')
  props['VpcConfig']={'SubnetIds':ref('SubnetIds'),'SecurityGroupIds':ref('SecurityGroupIds')}
 add(name,'AWS::Lambda::Function',props,'Database isolation' if vpc else 'Signature verification and internet fetch outside VPC',['Enable only after migration and secrets are verified','No message content in logs'])
 add(name+'Logs','AWS::Logs::LogGroup',{'LogGroupName':sub('/aws/lambda/karpilo-feedback-mail-${ResourceNamespace}-'+name.lower()),'RetentionInDays':30},'Bounded operational logs',['No email bodies or headers in logs'],DeletionPolicy='Retain',UpdateReplacePolicy='Retain')
 add(name+'Integration','AWS::ApiGatewayV2::Integration',{'ApiId':ref('ApiId'),'IntegrationType':'AWS_PROXY','IntegrationUri':arn(name),'PayloadFormatVersion':'2.0','TimeoutInMillis':29000},'Reuse existing feedback HTTP API')
add('DeliveryMapping','AWS::Lambda::EventSourceMapping',{'EventSourceArn':arn('DeliveryQueue'),'FunctionName':ref('Writer'),'BatchSize':1,'Enabled':{'Fn::If':['IsEnabled',True,False]},'FunctionResponseTypes':['ReportBatchItemFailures'],'ScalingConfig':{'MaximumConcurrency':2}},'Bound writer polling without reserving account concurrency',['Enable after schema and secrets; retry failures independently'])
add('DeliveryFailures','AWS::CloudWatch::Alarm',{'AlarmDescription':'Feedback email delivery requires investigation and replay','Namespace':'AWS/SQS','MetricName':'ApproximateNumberOfMessagesVisible','Dimensions':[{'Name':'QueueName','Value':{'Fn::GetAtt':['DeadLetterQueue','QueueName']}}],'Statistic':'Maximum','Period':60,'EvaluationPeriods':1,'Threshold':1,'ComparisonOperator':'GreaterThanOrEqualToThreshold','TreatMissingData':'notBreaching'},'Expose exhausted delivery retries in AWS/HQ alarm inventory')
for name,method,path,auth,function in [('Receive','POST','/v1/feedback-mail/resend','NONE','Receiver'),('Read','GET','/v1/feedback-mail','AWS_IAM','Writer'),('Review','POST','/v1/feedback-mail','AWS_IAM','Writer')]:
 add(name+'Route','AWS::ApiGatewayV2::Route',{'ApiId':ref('ApiId'),'RouteKey':method+' '+path,'AuthorizationType':auth,'Target':{'Fn::Join':['/',['integrations',ref(function+'Integration')]]}},'Provider webhook' if auth=='NONE' else 'Private founder queue',['Raw-body signature required' if auth=='NONE' else 'AWS_IAM plus pinned founder principal required'])
 add(name+'Invoke','AWS::Lambda::Permission',{'Action':'lambda:InvokeFunction','FunctionName':ref(function),'Principal':'apigateway.amazonaws.com','SourceAccount':ref('AWS::AccountId'),'SourceArn':sub('arn:aws:execute-api:${AWS::Region}:${AWS::AccountId}:${ApiId}/*/'+method+path)},'Permit only the matching API route')
add('HqInvoke','AWS::IAM::Policy',{'PolicyName':sub('${AWS::StackName}-hq'),'Users':[ref('HqUser')],'PolicyDocument':policy([allow(['execute-api:Invoke'],[sub('arn:aws:execute-api:${AWS::Region}:${AWS::AccountId}:${ApiId}/*/'+m+'/v1/feedback-mail') for m in ['GET','POST']])])},'Extend existing founder identity to mail queue only',['No provider, database or Lambda invoke permissions for HQ'])
add('MigrationRole','AWS::IAM::Role',{'AssumeRolePolicyDocument':assume,'ManagedPolicyArns':['arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole'],
 'Policies':{'Fn::If':['CanMigrate',[{'PolicyName':'TemporaryMailMigration','PolicyDocument':policy([allow(['secretsmanager:GetSecretValue'],[ref('MasterSecretArn'),ref('DatabaseSecret')]),allow(['secretsmanager:PutSecretValue'],ref('DatabaseSecret'))])}],[]]}},'Temporary additive schema setup',['Remove secret permissions and disable migration after applying020'])
add('Migration','AWS::Lambda::Function',{'FunctionName':ref('MigrationFunctionName'),'Runtime':'python3.13','Handler':'migrate.handler','Role':arn('MigrationRole'),'Layers':[ref('MigrationLayerArn')],
 'Code':{'S3Bucket':ref('ArtifactBucket'),'S3Key':ref('ArtifactKey')},'VpcConfig':{'SubnetIds':ref('SubnetIds'),'SecurityGroupIds':ref('SecurityGroupIds')},'Timeout':60,
 'ReservedConcurrentExecutions':{'Fn::If':['CanMigrate',ref('AWS::NoValue'),0]},'Environment':{'Variables':{'MASTER_SECRET_ARN':ref('MasterSecretArn'),'TARGET_SECRET_ARN':ref('DatabaseSecret')}}},'Apply020 without re-enabling or changing the historical migrator',['Explicit operation token; no existing schema rewrites'])
add('MigrationLogs','AWS::Logs::LogGroup',{'LogGroupName':sub('/aws/lambda/${MigrationFunctionName}'),'RetentionInDays':30},'Migration diagnostics without credentials',DeletionPolicy='Retain',UpdateReplacePolicy='Retain')
# Receiver failures surface as API 5xx; persistence failures retry through SQS/DLQ.
add('ApiErrors','AWS::CloudWatch::Alarm',{'AlarmDescription':'Feedback API returned server errors; inspect mail delivery retries and gateway health','Namespace':'AWS/ApiGateway','MetricName':'5xx','Dimensions':[{'Name':'ApiId','Value':ref('ApiId')}],'Statistic':'Sum','Period':60,'EvaluationPeriods':1,'Threshold':1,'ComparisonOperator':'GreaterThanOrEqualToThreshold','TreatMissingData':'notBreaching'},'Expose retryable failures to existing AWS/HQ alarm inventory',['Alarm alone does not notify email recipients; inspect and replay failed deliveries'])
parameters={
 'MigrationFunctionName':{'Type':'String','AllowedPattern':'[A-Za-z0-9_-]{1,64}'},
 'ResourceNamespace':{'Type':'String','AllowedPattern':'[a-zA-Z][a-zA-Z0-9-]{0,31}'},
 'ApiId':{'Type':'String','AllowedPattern':'[a-z0-9]+'},
 'ArtifactBucket':{'Type':'String','AllowedPattern':'[a-z0-9.-]+'},
 'ArtifactKey':{'Type':'String','AllowedPattern':'feedback-mail/[a-zA-Z0-9/_.-]+\\.zip'},
 'SubnetIds':{'Type':'List<AWS::EC2::Subnet::Id>'},'SecurityGroupIds':{'Type':'List<AWS::EC2::SecurityGroup::Id>'},
 'HqUser':{'Type':'String','Default':'karpilo-hq-preview-readonly','AllowedPattern':'[A-Za-z0-9+=,.@_-]+'},
 'Recipient':{'Type':'String','AllowedPattern':'[^\\s@]+@[^\\s@]+\\.[^\\s@]+','MaxLength':320},
 'Enabled':{'Type':'String','AllowedValues':['false','true'],'Default':'false'},
 'AllowMigration':{'Type':'String','AllowedValues':['false','true'],'Default':'false'},
 'MasterSecretArn':{'Type':'String','AllowedPattern':'arn:aws:secretsmanager:us-east-2:337058058945:secret:.+'},
 'MigrationLayerArn':{'Type':'String','AllowedPattern':'arn:aws:lambda:us-east-2:337058058945:layer:karpilo-step2-pg8000-[a-zA-Z0-9-]+:[0-9]+'}}
template={'AWSTemplateFormatVersion':'2010-09-09','Description':'Additive LoadIQ feedback email intake: public signed receiver, private PostgreSQL writer and IAM-protected HQ queue. Existing reviews stack and root MX remain intact.',
 'Metadata':{'AWSToolsMetrics':{'AWSAgentToolkit':'aws-cloudformation@3'},'com.aws.cloudformation.Context':{'ref':['README.md'],'must':['No account association or public review publication from email']}},
 'Parameters':parameters,'Conditions':{'IsEnabled':{'Fn::Equals':[ref('Enabled'),'true']},'CanMigrate':{'Fn::Equals':[ref('AllowMigration'),'true']}},'Resources':resources,
 'Outputs':{'ReceiverEndpoint':{'Value':sub('https://${ApiId}.execute-api.${AWS::Region}.amazonaws.com/v1/feedback-mail/resend'),'Description':'Verified receiving webhook endpoint'},'DatabaseSecretArn':{'Value':ref('DatabaseSecret'),'Description':'Database secret identifier only'},'ProviderSecretArn':{'Value':ref('ProviderSecret'),'Description':'Provider secret identifier only'},'MigrationFunction':{'Value':ref('Migration'),'Description':'Dedicated020 migration function'},'WriterFunction':{'Value':ref('Writer'),'Description':'Private mail persistence and reviewer function'}}}
Path(__file__).with_name('stack.json').write_text(json.dumps(template,indent=2)+'\n')
print('Generated',len(json.dumps(template).encode()),'bytes;',len(resources),'resources')
