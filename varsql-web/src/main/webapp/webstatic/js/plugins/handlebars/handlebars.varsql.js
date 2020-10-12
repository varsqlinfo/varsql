/**
handlebars custom function 
 */

;(function(Handlebars, VARSQL, VARSQLCont) {
	"use strict";
	
Handlebars.registerHelper("camelCase", function(text, options) {
    return VARSQL.util.convertCamel(text);
});

Handlebars.registerHelper("upperCase", function(text, options) {
    return VARSQL.util.toUpperCase(text);
});

Handlebars.registerHelper("lowerCase", function(text, options) {
    return VARSQL.util.capitalize(text);
});

Handlebars.registerHelper("capitalize", function(text, options) {
    return  VARSQL.util.capitalize(text);;
});

Handlebars.registerHelper("javaType", function(dbType, options) {
	var tmpDbType = VARSQLCont.dataType.getDataTypeInfo(dbType)
	return tmpDbType.javaType;
});

Handlebars.registerHelper("addChar", function(idx,ch) {
	return idx > 0 ? ch : '';
});

Handlebars.registerHelper("addPreSuffix", function(prefix, suffix , text) {
	return prefix + text + suffix;
});

Handlebars.registerHelper("isPk", function(item) {

	var constraintVal = item[VARSQLCont.tableColKey.CONSTRAINTS];
	if(constraintVal =='PK' || constraintVal.indexOf('PRIMARY') > -1 ){
		return true;
	}
	return false;
});

Handlebars.registerHelper("pkColumns", function(items) {
	var reval = [];

	var constraintsKey = VARSQLCont.tableColKey.CONSTRAINTS;
	for(var i =0 ; i<items.length;i++){
		var item = items[i];
		var constraintVal = item[constraintsKey];
		if(constraintVal =='PK' || constraintVal.indexOf('PRIMARY') > -1 ){
			reval.push(item);
		}
	}

	return reval;
});

Handlebars.registerHelper('xif', function (v1,o1,v2,mainOperator,v3,o2,v4,options) {
    var operators = {
         '==': function(a, b){ return a==b},
         '===': function(a, b){ return a===b},
         '!=': function(a, b){ return a!=b},
         '!==': function(a, b){ return a!==b},
         '<': function(a, b){ return a<b},
         '<=': function(a, b){ return a<=b},
         '>': function(a, b){ return a>b},
         '>=': function(a, b){ return a>=b},
         '&&': function(a, b){ return a&&b},
         '||': function(a, b){ return a||b},
      }
    var a1 = operators[o1](v1,v2);
    var a2 = operators[o2](v3,v4);
    var isTrue = operators[mainOperator](a1, a2);
    return isTrue ? options.fn(this) : options.inverse(this);
});

}(Handlebars, VARSQL, VARSQLCont));