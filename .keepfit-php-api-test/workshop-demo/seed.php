<?php
$answers=['goals'=>[], 'details'=>[], 'nutrition_flow'=>'garage', 'garage_scenes'=>true, 'expert_willingness'=>'no', 'achievement_categories'=>[],
    'nutrition_intent'=>'weight', 'movement_intent'=>'movement-daily', 'recovery_intent'=>'recovery-sleep',
    'habit_route'=>[
        'nutrition'=>['goal'=>'weight','ids'=>['weight-1','weight-3'],'primary'=>'weight-1','custom'=>''],
        'movement'=>['goal'=>'movement-daily','ids'=>['movement-daily-2'],'primary'=>'movement-daily-2','custom'=>''],
        'recovery'=>['goal'=>'recovery-sleep','ids'=>['recovery-sleep-1','recovery-sleep-3'],'primary'=>'recovery-sleep-1','custom'=>''],
    ]];
$data=array_fill_keys(['checks','metrics','experts','notices','draw','teams','questionnaires'],[]);
$data['season']='Питание';
$data['users']=[['id'=>'demo','name'=>'Демо KeepFit','login'=>'demo','role'=>'member','password'=>password_hash('Demo2026!', PASSWORD_DEFAULT)]];
$data['questionnaire_drafts']['demo']=['answers'=>$answers,'position'=>'review','changed_at'=>1,'no_experience'=>true];
file_put_contents($argv[1],json_encode($data,JSON_UNESCAPED_UNICODE));